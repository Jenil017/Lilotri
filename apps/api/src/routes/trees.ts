import { zValidator } from '@hono/zod-validator';
import {
  bboxSchema,
  commentEditSchema,
  commentSchema,
  createTreeSchema,
  dayKey,
  inGujaratBox,
  isWilted,
  LIMITS,
  POINTS,
  pointsToNext,
  REACTIONS,
  reactionSchema,
  stageIndex,
  type TreePoint,
} from '@lilotri/shared';
import { and, asc, between, count, desc, eq, inArray, isNull, lt, sql } from 'drizzle-orm';
import type { BatchItem } from 'drizzle-orm/batch';
import { Hono } from 'hono';
import { z } from 'zod';
import {
  commentReactions,
  comments,
  events,
  type NotificationPayload,
  notifications,
  reports,
  trees,
  users,
  waters,
} from '../db/schema';
import { alertAdmin } from '../lib/alert';
import { requireUser } from '../lib/auth';
import { type AppEnv, AppError, background, isUniqueViolation, ok } from '../lib/context';
import { assertClean } from '../lib/filter';
import { coarsen, reverseGeocode } from '../lib/geo';
import { validationHook } from '../lib/validation';

const idParam = zValidator('param', z.object({ id: z.string().min(1).max(64) }), validationHook);
const cursorQuery = zValidator(
  'query',
  z.object({ before: z.coerce.number().int().positive().optional() }),
  validationHook,
);
type Batch = [BatchItem<'sqlite'>, ...BatchItem<'sqlite'>[]];

async function findTree(db: AppEnv['Variables']['db'], id: string) {
  const [tree] = await db
    .select()
    .from(trees)
    .where(and(eq(trees.id, id), isNull(trees.deletedAt)))
    .limit(1);
  if (!tree) throw new AppError(404, 'TREE_NOT_FOUND', 'That tree is no longer on the map.');
  return tree;
}

/** A live comment written by this user, or a 404/403. */
async function ownComment(db: AppEnv['Variables']['db'], id: string, userId: string) {
  const [row] = await db
    .select({ userId: comments.userId, createdAt: comments.createdAt })
    .from(comments)
    .where(and(eq(comments.id, id), isNull(comments.deletedAt)))
    .limit(1);
  if (!row) throw new AppError(404, 'COMMENT_NOT_FOUND', 'That comment is gone.');
  if (row.userId !== userId) throw new AppError(403, 'NOT_YOURS', 'You can only change your own comments.');
  return row;
}

export const treesRoutes = new Hono<AppEnv>()
  // ponytail: whole-viewport fetch, fine to ~50k trees; switch to PMTiles vector tiles beyond that.
  .get('/trees', zValidator('query', bboxSchema, validationHook), async (c) => {
    const [west, south, east, north] = c.req.valid('query').bbox;
    const rows = await c.var.db
      .select({
        id: trees.id,
        sp: trees.species,
        lat: trees.lat,
        lng: trees.lng,
        plantedAt: trees.plantedAt,
        waterCount: trees.waterCount,
        lastWateredAt: trees.lastWateredAt,
      })
      .from(trees)
      .where(and(between(trees.lng, west, east), between(trees.lat, south, north), isNull(trees.deletedAt)))
      .limit(20_000);
    const now = Date.now();
    const points: TreePoint[] = rows.map((t) => ({
      id: t.id,
      sp: t.sp,
      lat: t.lat,
      lng: t.lng,
      stage: stageIndex(t.plantedAt, t.waterCount, now),
      wilted: isWilted(t.plantedAt, t.lastWateredAt, now),
    }));
    c.header('Cache-Control', 'public, max-age=20');
    return ok(c, points);
  })

  .get('/trees/:id', idParam, async (c) => {
    const { id } = c.req.valid('param');
    const [row] = await c.var.db
      .select({
        tree: trees,
        owner: { username: users.username, avatar: users.avatar, isCreator: users.isCreator },
      })
      .from(trees)
      .innerJoin(users, eq(users.id, trees.userId))
      .where(and(eq(trees.id, id), isNull(trees.deletedAt)))
      .limit(1);
    if (!row) throw new AppError(404, 'TREE_NOT_FOUND', 'That tree is no longer on the map.');
    const me = c.var.user;
    let wateredToday = false;
    if (me) {
      const [w] = await c.var.db
        .select({ n: count() })
        .from(waters)
        .where(and(eq(waters.treeId, id), eq(waters.userId, me.id), eq(waters.day, dayKey())));
      wateredToday = (w?.n ?? 0) > 0;
    }
    const t = row.tree;
    return ok(c, {
      id: t.id,
      species: t.species,
      lat: t.lat,
      lng: t.lng,
      city: t.city,
      area: t.area,
      note: t.note,
      waterCount: t.waterCount,
      plantedAt: t.plantedAt,
      stage: stageIndex(t.plantedAt, t.waterCount),
      toNext: pointsToNext(t.plantedAt, t.waterCount),
      wilted: isWilted(t.plantedAt, t.lastWateredAt),
      owner: row.owner,
      isMine: me?.id === t.userId,
      wateredToday,
    });
  })

  // Planted trees are permanent: there is deliberately no endpoint that moves or edits one.
  .post('/trees', zValidator('json', createTreeSchema, validationHook), async (c) => {
    const user = requireUser(c.var.user);
    const input = c.req.valid('json');
    const note = input.note || null;
    if (!inGujaratBox(input.lng, input.lat))
      throw new AppError(400, 'OUTSIDE_GUJARAT', 'Trees can only be planted in Gujarat.');
    assertClean(note ?? undefined, 'tip');

    const today = dayKey();
    const [already] = await c.var.db
      .select({ n: count() })
      .from(trees)
      .where(and(eq(trees.userId, user.id), eq(trees.day, today)));
    if ((already?.n ?? 0) >= LIMITS.plantsPerDay) {
      throw new AppError(429, 'PLANT_LIMIT', "You've planted today's tree. Come back tomorrow!");
    }

    const place = await reverseGeocode(input.lat, input.lng);
    if (!place?.state.toLowerCase().includes('gujarat')) {
      throw new AppError(400, 'OUTSIDE_GUJARAT', 'Trees can only be planted in Gujarat.');
    }

    const id = crypto.randomUUID();
    const now = Date.now();
    const spot = coarsen(input.lat, input.lng, id);
    try {
      await c.var.db.batch([
        c.var.db.insert(trees).values({
          id,
          userId: user.id,
          species: input.species,
          lat: spot.lat,
          lng: spot.lng,
          city: place.city,
          area: place.area,
          note,
          plantedAt: now,
          day: today,
        }),
        c.var.db
          .update(users)
          .set({ points: sql`${users.points} + ${POINTS.plant}` })
          .where(eq(users.id, user.id)),
        c.var.db.insert(events).values({
          id: crypto.randomUUID(),
          type: 'plant',
          actor: user.username,
          userId: user.id,
          treeId: id,
          species: input.species,
          city: place.city,
          area: place.area,
          createdAt: now,
        }),
      ]);
    } catch (err) {
      if (isUniqueViolation(err))
        throw new AppError(429, 'PLANT_LIMIT', "You've planted today's tree. Come back tomorrow!");
      throw err;
    }
    const point: TreePoint = { id, sp: input.species, lat: spot.lat, lng: spot.lng, stage: 0, wilted: false };
    return ok(c, { tree: point, city: place.city, area: place.area }, 201);
  })

  .post('/trees/:id/water', idParam, async (c) => {
    const user = requireUser(c.var.user);
    const { id: treeId } = c.req.valid('param');
    const tree = await findTree(c.var.db, treeId);
    const own = tree.userId === user.id;
    const [home] = await c.var.db
      .select({ area: trees.area })
      .from(trees)
      .where(eq(trees.userId, user.id))
      .orderBy(desc(trees.plantedAt))
      .limit(1);

    const wid = crypto.randomUUID();
    const today = dayKey();
    const now = Date.now();
    const done = sql`EXISTS (SELECT 1 FROM waters WHERE id = ${wid})`;
    const payload: NotificationPayload = {
      by: user.username,
      byArea: home?.area ?? null,
      treeId,
      treeArea: tree.area,
      species: tree.species,
    };
    // Every statement after the first only applies if the capped insert happened, so the daily limit
    // holds even under concurrent requests (one atomic batch, one round trip).
    const stmts: BatchItem<'sqlite'>[] = [
      c.var.db.run(sql`INSERT INTO waters (id, tree_id, user_id, day, created_at)
        SELECT ${wid}, ${treeId}, ${user.id}, ${today}, ${now}
        WHERE (SELECT count(*) FROM waters WHERE user_id = ${user.id} AND day = ${today}) < ${LIMITS.watersPerDay}`),
      c.var.db.run(
        sql`UPDATE trees SET water_count = water_count + 1, last_watered_at = ${now} WHERE id = ${treeId} AND ${done}`,
      ),
      c.var.db.run(sql`INSERT INTO events (id, type, actor, user_id, tree_id, species, city, area, created_at)
        SELECT ${crypto.randomUUID()}, 'water', ${user.username}, ${user.id}, ${treeId}, ${tree.species}, ${tree.city}, ${tree.area}, ${now}
        WHERE ${done}`),
    ];
    if (!own) {
      stmts.push(
        c.var.db.run(sql`UPDATE users SET points = points + ${POINTS.waterOther} WHERE id = ${user.id} AND ${done}`),
        c.var.db.run(
          sql`UPDATE users SET points = points + ${POINTS.receiveWater} WHERE id = ${tree.userId} AND ${done}`,
        ),
        c.var.db.run(sql`INSERT INTO notifications (id, user_id, type, payload, read, created_at)
          SELECT ${crypto.randomUUID()}, ${tree.userId}, 'water', ${JSON.stringify(payload)}, 0, ${now} WHERE ${done}`),
      );
    }
    let inserted: number;
    try {
      const results = await c.var.db.batch(stmts as Batch);
      inserted = (results[0] as { rowsAffected: number }).rowsAffected;
    } catch (err) {
      if (isUniqueViolation(err)) throw new AppError(409, 'ALREADY_WATERED', 'You already watered this tree today.');
      throw err;
    }
    if (!inserted) throw new AppError(429, 'WATER_LIMIT', "You've used today's 3 waters. More tomorrow!");
    return ok(c, { waterCount: tree.waterCount + 1, pointsEarned: own ? 0 : POINTS.waterOther });
  })

  /** Top-level comments, newest first (20 per page), each with its replies oldest first and reaction counts. */
  .get('/trees/:id/comments', idParam, cursorQuery, async (c) => {
    const { id } = c.req.valid('param');
    const { before } = c.req.valid('query');
    const db = c.var.db;
    const viewer = c.var.user?.id ?? null;
    const cols = {
      id: comments.id,
      parentId: comments.parentId,
      userId: comments.userId,
      body: comments.body,
      createdAt: comments.createdAt,
      editedAt: comments.editedAt,
      deletedAt: comments.deletedAt,
      author: { username: users.username, avatar: users.avatar, isCreator: users.isCreator },
    };
    const top = await db
      .select(cols)
      .from(comments)
      .innerJoin(users, eq(users.id, comments.userId))
      .where(
        and(
          eq(comments.treeId, id),
          isNull(comments.parentId),
          eq(comments.hidden, false),
          before ? lt(comments.createdAt, before) : undefined,
        ),
      )
      .orderBy(desc(comments.createdAt))
      .limit(20);
    if (!top.length) return ok(c, []);
    const replies = await db
      .select(cols)
      .from(comments)
      .innerJoin(users, eq(users.id, comments.userId))
      .where(
        and(
          inArray(
            comments.parentId,
            top.map((r) => r.id),
          ),
          eq(comments.hidden, false),
          isNull(comments.deletedAt),
        ),
      )
      .orderBy(asc(comments.createdAt));
    const ids = [...top, ...replies].map((r) => r.id);
    const [counts, mine] = await Promise.all([
      db
        .select({ commentId: commentReactions.commentId, emoji: commentReactions.emoji, n: count() })
        .from(commentReactions)
        .where(inArray(commentReactions.commentId, ids))
        .groupBy(commentReactions.commentId, commentReactions.emoji),
      viewer
        ? db
            .select({ commentId: commentReactions.commentId, emoji: commentReactions.emoji })
            .from(commentReactions)
            .where(and(eq(commentReactions.userId, viewer), inArray(commentReactions.commentId, ids)))
        : [],
    ]);
    const mineBy = new Map(mine.map((m) => [m.commentId, m.emoji]));
    const shape = (r: (typeof top)[number]) => ({
      id: r.id,
      body: r.deletedAt ? '' : r.body,
      createdAt: r.createdAt,
      edited: r.editedAt !== null,
      deleted: r.deletedAt !== null,
      own: r.userId === viewer,
      author: r.author,
      reactions: REACTIONS.map((emoji) => ({
        emoji,
        count: counts.find((x) => x.commentId === r.id && x.emoji === emoji)?.n ?? 0,
      })).filter((x) => x.count > 0),
      mine: mineBy.get(r.id) ?? null,
    });
    const rows = top
      .map((t) => ({ ...shape(t), replies: replies.filter((r) => r.parentId === t.id).map(shape) }))
      // A deleted comment stays only as the head of its replies.
      .filter((t) => !t.deleted || t.replies.length > 0);
    return ok(c, rows);
  })

  .post('/trees/:id/comments', idParam, zValidator('json', commentSchema, validationHook), async (c) => {
    const user = requireUser(c.var.user);
    const { id: treeId } = c.req.valid('param');
    const { body, parentId } = c.req.valid('json');
    assertClean(body, 'comment');
    const [last] = await c.var.db
      .select({ at: comments.createdAt })
      .from(comments)
      .where(eq(comments.userId, user.id))
      .orderBy(desc(comments.createdAt))
      .limit(1);
    if (last && Date.now() - last.at < LIMITS.commentGapMs) {
      throw new AppError(429, 'SLOW_DOWN', 'Easy there. Wait a few seconds between comments.');
    }
    const tree = await findTree(c.var.db, treeId);
    // Replies are one level deep: replying to a reply attaches to its top-level comment.
    let parent: { topId: string; userId: string } | null = null;
    if (parentId) {
      const [p] = await c.var.db
        .select({ parentId: comments.parentId, userId: comments.userId, treeId: comments.treeId })
        .from(comments)
        .where(and(eq(comments.id, parentId), eq(comments.hidden, false), isNull(comments.deletedAt)))
        .limit(1);
      if (!p || p.treeId !== treeId) throw new AppError(404, 'COMMENT_NOT_FOUND', 'That comment is gone.');
      parent = { topId: p.parentId ?? parentId, userId: p.userId };
    }
    const now = Date.now();
    const id = crypto.randomUUID();
    const notice = { by: user.username, byArea: null, treeId, treeArea: tree.area, species: tree.species };
    const stmts: BatchItem<'sqlite'>[] = [
      c.var.db.insert(comments).values({ id, treeId, parentId: parent?.topId, userId: user.id, body, createdAt: now }),
      c.var.db.insert(events).values({
        id: crypto.randomUUID(),
        type: 'comment',
        actor: user.username,
        userId: user.id,
        treeId,
        species: tree.species,
        city: tree.city,
        area: tree.area,
        createdAt: now,
      }),
    ];
    if (parent && parent.userId !== user.id) {
      stmts.push(
        c.var.db
          .insert(notifications)
          .values({ id: crypto.randomUUID(), userId: parent.userId, type: 'reply', payload: notice, createdAt: now }),
      );
    }
    if (tree.userId !== user.id && tree.userId !== parent?.userId) {
      stmts.push(
        c.var.db
          .insert(notifications)
          .values({ id: crypto.randomUUID(), userId: tree.userId, type: 'comment', payload: notice, createdAt: now }),
      );
    }
    await c.var.db.batch(stmts as Batch);
    return ok(c, { id }, 201);
  })

  .patch('/comments/:id', idParam, zValidator('json', commentEditSchema, validationHook), async (c) => {
    const user = requireUser(c.var.user);
    const { id } = c.req.valid('param');
    const { body } = c.req.valid('json');
    const row = await ownComment(c.var.db, id, user.id);
    if (Date.now() - row.createdAt > LIMITS.commentEditMs) {
      throw new AppError(403, 'EDIT_CLOSED', 'Comments can only be edited for 15 minutes after posting.');
    }
    assertClean(body, 'comment');
    await c.var.db.update(comments).set({ body, editedAt: Date.now() }).where(eq(comments.id, id));
    return ok(c, { id });
  })

  .delete('/comments/:id', idParam, async (c) => {
    const user = requireUser(c.var.user);
    const { id } = c.req.valid('param');
    await ownComment(c.var.db, id, user.id);
    await c.var.db.batch([
      c.var.db.update(comments).set({ body: '', deletedAt: Date.now() }).where(eq(comments.id, id)),
      c.var.db.delete(commentReactions).where(eq(commentReactions.commentId, id)),
    ]);
    return ok(c, { id });
  })

  /** Same emoji again removes it; a different one replaces it. */
  .post('/comments/:id/reaction', idParam, zValidator('json', reactionSchema, validationHook), async (c) => {
    const user = requireUser(c.var.user);
    const { id } = c.req.valid('param');
    const { emoji } = c.req.valid('json');
    const db = c.var.db;
    const [target] = await db
      .select({ id: comments.id })
      .from(comments)
      .where(and(eq(comments.id, id), eq(comments.hidden, false), isNull(comments.deletedAt)))
      .limit(1);
    if (!target) throw new AppError(404, 'COMMENT_NOT_FOUND', 'That comment is gone.');
    const key = and(eq(commentReactions.commentId, id), eq(commentReactions.userId, user.id));
    const [current] = await db.select({ emoji: commentReactions.emoji }).from(commentReactions).where(key).limit(1);
    if (current?.emoji === emoji) {
      await db.delete(commentReactions).where(key);
      return ok(c, { mine: null });
    }
    await db
      .insert(commentReactions)
      .values({ commentId: id, userId: user.id, emoji, createdAt: Date.now() })
      .onConflictDoUpdate({ target: [commentReactions.commentId, commentReactions.userId], set: { emoji } });
    return ok(c, { mine: emoji });
  })

  .post('/comments/:id/report', idParam, async (c) => {
    const user = requireUser(c.var.user);
    const { id } = c.req.valid('param');
    const [exists] = await c.var.db.select({ id: comments.id }).from(comments).where(eq(comments.id, id)).limit(1);
    if (!exists) throw new AppError(404, 'COMMENT_NOT_FOUND', 'That comment is gone.');
    try {
      const [, , after] = await c.var.db.batch([
        c.var.db.insert(reports).values({ commentId: id, userId: user.id, createdAt: Date.now() }),
        c.var.db
          .update(comments)
          .set({
            reportCount: sql`${comments.reportCount} + 1`,
            hidden: sql`CASE WHEN ${comments.reportCount} + 1 >= ${LIMITS.reportsToHide} THEN 1 ELSE ${comments.hidden} END`,
          })
          .where(eq(comments.id, id)),
        c.var.db
          .select({ body: comments.body, reportCount: comments.reportCount })
          .from(comments)
          .where(eq(comments.id, id)),
      ]);
      const comment = after[0];
      if (!comment) throw new AppError(404, 'COMMENT_NOT_FOUND', 'That comment is gone.');
      if (comment.reportCount === LIMITS.reportsToHide) {
        background(
          c,
          alertAdmin(c.env, `Lilotri: comment hidden after ${LIMITS.reportsToHide} reports\n${id}\n"${comment.body}"`),
        );
      }
    } catch (err) {
      if (isUniqueViolation(err)) throw new AppError(409, 'ALREADY_REPORTED', 'You already reported this comment.');
      throw err;
    }
    return ok(c, { reported: true });
  });
