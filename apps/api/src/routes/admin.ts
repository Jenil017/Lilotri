import { eq, inArray, or } from 'drizzle-orm';
import { Hono } from 'hono';
import { createMiddleware } from 'hono/factory';
import {
  commentReactions,
  comments,
  events,
  notifications,
  reports,
  sessions,
  trees,
  users,
  waters,
} from '../db/schema';
import { sha256 } from '../lib/auth';
import { type AppEnv, AppError, ok } from '../lib/context';

/** Constant-time check of the X-Admin-Secret header (hashing both sides equalises length). */
const requireAdmin = createMiddleware<AppEnv>(async (c, next) => {
  const secret = c.env.ADMIN_SECRET;
  const given = c.req.header('X-Admin-Secret') ?? '';
  if (!secret) throw new AppError(404, 'NOT_FOUND', 'Not found.');
  const [a, b] = await Promise.all([sha256(secret), sha256(given)]);
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  if (diff !== 0) throw new AppError(404, 'NOT_FOUND', 'Not found.');
  await next();
});

export const adminRoutes = new Hono<AppEnv>()
  .use(requireAdmin)
  .delete('/comments/:id', async (c) => {
    await c.var.db
      .update(comments)
      .set({ hidden: true })
      .where(eq(comments.id, c.req.param('id')));
    return ok(c, { hidden: true });
  })
  .post('/ban/:userId', async (c) => {
    await c.var.db
      .update(users)
      .set({ isBanned: true })
      .where(eq(users.id, c.req.param('userId')));
    return ok(c, { banned: true });
  })
  // Removes every seed account and everything it made.
  .post('/seed/purge', async (c) => {
    const db = c.var.db;
    const seedUsers = await db.select({ id: users.id }).from(users).where(eq(users.isSeed, true));
    const ids = seedUsers.map((u) => u.id);
    if (!ids.length) return ok(c, { removedUsers: 0 });
    const seedTrees = db.select({ id: trees.id }).from(trees).where(eq(trees.isSeed, true));
    const seedComments = db
      .select({ id: comments.id })
      .from(comments)
      .where(or(inArray(comments.treeId, seedTrees), inArray(comments.userId, ids)));
    // No FK cascades (enforcement differs between local libsql and Turso), so dependants go first, explicitly.
    await db.batch([
      db.delete(reports).where(or(inArray(reports.commentId, seedComments), inArray(reports.userId, ids))),
      db
        .delete(commentReactions)
        .where(or(inArray(commentReactions.commentId, seedComments), inArray(commentReactions.userId, ids))),
      db.delete(sessions).where(inArray(sessions.userId, ids)),
      db.delete(comments).where(or(inArray(comments.treeId, seedTrees), inArray(comments.userId, ids))),
      db.delete(notifications).where(inArray(notifications.userId, ids)),
      db.delete(waters).where(inArray(waters.treeId, seedTrees)),
      db.delete(waters).where(inArray(waters.userId, ids)),
      db.delete(events).where(or(inArray(events.userId, ids), inArray(events.treeId, seedTrees))),
      db.delete(trees).where(eq(trees.isSeed, true)),
      db.delete(users).where(inArray(users.id, ids)),
    ]);
    return ok(c, { removedUsers: ids.length });
  });
