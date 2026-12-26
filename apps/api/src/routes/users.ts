import { zValidator } from '@hono/zod-validator';
import { createUserSchema, dayKey, LIMITS, updateMeSchema } from '@lilotri/shared';
import { and, count, desc, eq, gt } from 'drizzle-orm';
import { Hono } from 'hono';
import { emailCodes, events, notifications, sessions, trees, users, waters } from '../db/schema';
import { randomToken, requestTokenHash, requireUser, sha256 } from '../lib/auth';
import { type AppEnv, AppError, isUniqueViolation, ok } from '../lib/context';
import { assertClean } from '../lib/filter';
import { validationHook } from '../lib/validation';

export const publicUser = (u: typeof users.$inferSelect) => ({
  id: u.id,
  username: u.username,
  avatar: u.avatar,
  points: u.points,
  isCreator: u.isCreator,
  createdAt: u.createdAt,
});

export const usersRoutes = new Hono<AppEnv>()
  /** Finishes sign-up for an email verified by /auth/email/verify. The ticket works once. */
  .post('/users', zValidator('json', createUserSchema, validationHook), async (c) => {
    const input = c.req.valid('json');
    assertClean(input.username, 'username');
    const db = c.var.db;
    const now = Date.now();
    const [pending] = await db
      .select({ email: emailCodes.email })
      .from(emailCodes)
      .where(and(eq(emailCodes.ticketHash, await sha256(input.ticket)), gt(emailCodes.expiresAt, now)))
      .limit(1);
    if (!pending) throw new AppError(400, 'TICKET_EXPIRED', 'Your email check expired. Enter your email again.');
    const token = randomToken();
    const id = crypto.randomUUID();
    try {
      await db.batch([
        db.insert(users).values({
          id,
          username: input.username,
          usernameKey: input.username.toLowerCase(),
          email: pending.email,
          avatar: input.avatar,
          gender: input.gender ?? null,
          createdAt: now,
          updatedAt: now,
        }),
        db
          .insert(sessions)
          .values({ id: crypto.randomUUID(), userId: id, tokenHash: await sha256(token), createdAt: now }),
        db
          .insert(events)
          .values({ id: crypto.randomUUID(), type: 'join', actor: input.username, userId: id, createdAt: now }),
        db.delete(emailCodes).where(eq(emailCodes.email, pending.email)),
      ]);
    } catch (err) {
      if (isUniqueViolation(err, 'users.email')) {
        throw new AppError(409, 'EMAIL_TAKEN', 'This email already has an account. Sign in instead.');
      }
      if (isUniqueViolation(err)) throw new AppError(409, 'USERNAME_TAKEN', 'That username is taken. Try another.');
      throw err;
    }
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return ok(c, { token, user: publicUser(user!) }, 201);
  })

  .get('/me', async (c) => {
    const user = requireUser(c.var.user);
    const today = dayKey();
    const [planted, watered, latest, treeCount, waterCount, unread] = await c.var.db.batch([
      c.var.db
        .select({ n: count() })
        .from(trees)
        .where(and(eq(trees.userId, user.id), eq(trees.day, today))),
      c.var.db
        .select({ n: count() })
        .from(waters)
        .where(and(eq(waters.userId, user.id), eq(waters.day, today))),
      c.var.db
        .select({ id: trees.id, lat: trees.lat, lng: trees.lng, species: trees.species })
        .from(trees)
        .where(eq(trees.userId, user.id))
        .orderBy(desc(trees.plantedAt))
        .limit(1),
      c.var.db.select({ n: count() }).from(trees).where(eq(trees.userId, user.id)),
      c.var.db.select({ n: count() }).from(waters).where(eq(waters.userId, user.id)),
      c.var.db
        .select({ n: count() })
        .from(notifications)
        .where(and(eq(notifications.userId, user.id), eq(notifications.read, false))),
    ]);
    return ok(c, {
      user: publicUser(user),
      today: {
        plantsLeft: Math.max(0, LIMITS.plantsPerDay - (planted[0]?.n ?? 0)),
        watersLeft: Math.max(0, LIMITS.watersPerDay - (watered[0]?.n ?? 0)),
      },
      totals: { trees: treeCount[0]?.n ?? 0, waters: waterCount[0]?.n ?? 0 },
      latestTree: latest[0] ?? null,
      unread: unread[0]?.n ?? 0,
    });
  })

  .patch('/me', zValidator('json', updateMeSchema, validationHook), async (c) => {
    const user = requireUser(c.var.user);
    const input = c.req.valid('json');
    assertClean(input.username, 'username');
    try {
      await c.var.db
        .update(users)
        .set({
          ...(input.username && { username: input.username, usernameKey: input.username.toLowerCase() }),
          ...(input.avatar && { avatar: input.avatar }),
          updatedAt: Date.now(),
        })
        .where(eq(users.id, user.id));
    } catch (err) {
      if (isUniqueViolation(err)) throw new AppError(409, 'USERNAME_TAKEN', 'That username is taken. Try another.');
      throw err;
    }
    const [fresh] = await c.var.db.select().from(users).where(eq(users.id, user.id));
    return ok(c, publicUser(fresh!));
  })

  /** Signs this device out (other devices stay signed in). */
  .post('/me/logout', async (c) => {
    requireUser(c.var.user);
    const hash = await requestTokenHash(c.req.header('Authorization'));
    if (hash) await c.var.db.delete(sessions).where(eq(sessions.tokenHash, hash));
    return ok(c, { done: true });
  })

  .get('/me/notifications', async (c) => {
    const user = requireUser(c.var.user);
    const rows = await c.var.db
      .select({
        id: notifications.id,
        type: notifications.type,
        payload: notifications.payload,
        read: notifications.read,
        createdAt: notifications.createdAt,
      })
      .from(notifications)
      .where(eq(notifications.userId, user.id))
      .orderBy(desc(notifications.createdAt))
      .limit(30);
    return ok(c, rows);
  })

  .post('/me/notifications/read', async (c) => {
    const user = requireUser(c.var.user);
    await c.var.db
      .update(notifications)
      .set({ read: true })
      .where(and(eq(notifications.userId, user.id), eq(notifications.read, false)));
    return ok(c, { done: true });
  });
