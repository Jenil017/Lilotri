import { zValidator } from '@hono/zod-validator';
import { nextGoal, searchSchema } from '@lilotri/shared';
import { and, count, countDistinct, desc, eq, isNull, sql } from 'drizzle-orm';
import { Hono } from 'hono';
import { z } from 'zod';
import { events, trees, users, waters } from '../db/schema';
import { type AppEnv, ok } from '../lib/context';
import { searchPlaces } from '../lib/geo';
import { validationHook } from '../lib/validation';

const DAY_MS = 86_400_000;
const REAL_USERS_TO_HIDE_SEED = 50;

/** Seed accounts drop out of rankings once enough real people have joined. */
async function hideSeed(db: AppEnv['Variables']['db']) {
  const [real] = await db.select({ n: count() }).from(users).where(eq(users.isSeed, false));
  return (real?.n ?? 0) > REAL_USERS_TO_HIDE_SEED;
}

/** Cache a GET in the Workers edge cache; a no-op on the Node dev server. */
async function edgeCached<R extends Response>(req: Request, ttl: number, build: () => Promise<R>): Promise<R> {
  const cache = (globalThis as { caches?: { default?: Cache } }).caches?.default;
  if (!cache) return build();
  const hit = await cache.match(req);
  // A cached hit is the same JSON the typed builder produced earlier.
  if (hit) return hit as R;
  const res = await build();
  if (res.ok) {
    const copy = new Response(res.clone().body, res);
    copy.headers.set('Cache-Control', `public, max-age=${ttl}`);
    await cache.put(req, copy);
  }
  return res;
}

export const boardRoutes = new Hono<AppEnv>()
  .get('/stats', async (c) => {
    const db = c.var.db;
    const live = isNull(trees.deletedAt);
    const fullAt = sql`((${Date.now()} - ${trees.plantedAt}) / ${DAY_MS}) + ${trees.waterCount} >= 15`;
    const [[t], [w], [b]] = await db.batch([
      db
        .select({ trees: count(), cities: countDistinct(trees.city) })
        .from(trees)
        .where(live),
      db.select({ n: count() }).from(waters),
      db.select({ n: count() }).from(trees).where(and(live, fullAt)),
    ]);
    const total = t?.trees ?? 0;
    c.header('Cache-Control', 'public, max-age=20');
    return ok(c, {
      trees: total,
      cities: t?.cities ?? 0,
      waters: w?.n ?? 0,
      inBloom: b?.n ?? 0,
      nextGoal: nextGoal(total),
    });
  })

  .get('/leaderboard/cities', async (c) => {
    const db = c.var.db;
    const where = (await hideSeed(db))
      ? and(isNull(trees.deletedAt), eq(trees.isSeed, false))
      : isNull(trees.deletedAt);
    const rows = await db
      .select({ name: trees.city, trees: count(), waters: sql<number>`coalesce(sum(${trees.waterCount}), 0)` })
      .from(trees)
      .where(where)
      .groupBy(trees.city)
      .orderBy(desc(count()))
      .limit(20);
    return ok(c, rows);
  })

  .get(
    '/leaderboard/areas',
    zValidator('query', z.object({ city: z.string().trim().min(1).max(80) }), validationHook),
    async (c) => {
      const db = c.var.db;
      const { city } = c.req.valid('query');
      const base = and(isNull(trees.deletedAt), eq(trees.city, city));
      const where = (await hideSeed(db)) ? and(base, eq(trees.isSeed, false)) : base;
      const rows = await db
        .select({ name: trees.area, trees: count(), waters: sql<number>`coalesce(sum(${trees.waterCount}), 0)` })
        .from(trees)
        .where(where)
        .groupBy(trees.area)
        .orderBy(desc(count()))
        .limit(20);
      return ok(c, rows);
    },
  )

  // ponytail: correlated counts per row, fine for a top-100; precompute totals on users if it slows.
  .get('/leaderboard/users', async (c) => {
    const db = c.var.db;
    const where = (await hideSeed(db))
      ? and(eq(users.isBanned, false), eq(users.isSeed, false))
      : eq(users.isBanned, false);
    const rows = await db
      .select({
        username: users.username,
        avatar: users.avatar,
        isCreator: users.isCreator,
        points: users.points,
        joinedAt: users.createdAt,
        // Qualified by hand: Drizzle renders ${users.id} as a bare "id", which the subquery binds to its own table.
        trees: sql<number>`(SELECT count(*) FROM trees WHERE trees.user_id = "users"."id" AND trees.deleted_at IS NULL)`,
        waters: sql<number>`(SELECT count(*) FROM waters WHERE waters.user_id = "users"."id")`,
      })
      .from(users)
      .where(where)
      .orderBy(desc(users.points), users.createdAt)
      .limit(100);
    return ok(c, rows);
  })

  .get('/activity', async (c) => {
    const rows = await c.var.db
      .select({
        id: events.id,
        type: events.type,
        actor: events.actor,
        species: events.species,
        city: events.city,
        area: events.area,
        text: events.text,
        treeId: events.treeId,
        createdAt: events.createdAt,
      })
      .from(events)
      .orderBy(desc(events.createdAt))
      .limit(30);
    return ok(c, rows);
  })

  .get('/search', zValidator('query', searchSchema, validationHook), async (c) => {
    const { q } = c.req.valid('query');
    return edgeCached(c.req.raw, 86_400, async () => ok(c, await searchPlaces(q)));
  });
