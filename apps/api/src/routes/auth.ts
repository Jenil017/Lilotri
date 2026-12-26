import { zValidator } from '@hono/zod-validator';
import { emailStartSchema, emailVerifySchema, LIMITS } from '@lilotri/shared';
import { and, eq, gt, lt, sql } from 'drizzle-orm';
import { Hono } from 'hono';
import { emailCodes, sessions, users } from '../db/schema';
import { codeHash, otpCode, randomToken, sha256 } from '../lib/auth';
import { type AppEnv, AppError, ok } from '../lib/context';
import { sendCode } from '../lib/mail';
import { validationHook } from '../lib/validation';
import { publicUser } from './users';

const HOUR_MS = 3_600_000;
const TICKET_TTL_MS = 30 * 60_000;
const USED = 'used'; // never equals a hex hash, so a spent code can't verify again

// ponytail: limits are per email. Add Turnstile + a per-IP Workers rate limit before launch (plan milestone 6).
export const authRoutes = new Hono<AppEnv>()
  /** Sends a 6-digit code. Same response whether or not an account exists (no email enumeration). */
  .post('/auth/email/start', zValidator('json', emailStartSchema, validationHook), async (c) => {
    const { email } = c.req.valid('json');
    const db = c.var.db;
    const now = Date.now();
    const [row] = await db.select().from(emailCodes).where(eq(emailCodes.email, email)).limit(1);
    if (row && now - row.sentAt < LIMITS.codeResendMs) {
      throw new AppError(429, 'CODE_WAIT', 'We just sent a code. Wait a minute before asking for another.');
    }
    const sameWindow = !!row && now - row.windowStart < HOUR_MS;
    if (sameWindow && row.sendCount >= LIMITS.codeSendsPerHour) {
      throw new AppError(429, 'CODE_LIMIT', 'Too many codes for this email. Try again in an hour.');
    }
    const code = otpCode();
    const fields = {
      codeHash: await codeHash(email, code),
      expiresAt: now + LIMITS.codeTtlMs,
      attempts: 0,
      sentAt: now,
      windowStart: sameWindow ? row.windowStart : now,
      sendCount: sameWindow ? row.sendCount + 1 : 1,
      ticketHash: null,
    };
    await db
      .insert(emailCodes)
      .values({ email, ...fields })
      .onConflictDoUpdate({ target: emailCodes.email, set: fields });
    try {
      await sendCode(c.env, email, code);
    } catch (err) {
      // Let the person retry at once instead of waiting out the resend gap for an email that never left.
      await db.update(emailCodes).set({ sentAt: 0 }).where(eq(emailCodes.email, email));
      throw err;
    }
    return ok(c, { sent: true });
  })

  /** Checks the code. Existing account: signs this device in. New email: returns a one-time sign-up ticket. */
  .post('/auth/email/verify', zValidator('json', emailVerifySchema, validationHook), async (c) => {
    const { email, code } = c.req.valid('json');
    const db = c.var.db;
    const now = Date.now();
    // Count the attempt first, atomically: at most LIMITS.codeAttempts guesses per code even under parallel requests.
    const [attempt] = await db
      .update(emailCodes)
      .set({ attempts: sql`${emailCodes.attempts} + 1` })
      .where(
        and(eq(emailCodes.email, email), lt(emailCodes.attempts, LIMITS.codeAttempts), gt(emailCodes.expiresAt, now)),
      )
      .returning({ codeHash: emailCodes.codeHash, attempts: emailCodes.attempts });
    if (!attempt) {
      throw new AppError(400, 'CODE_EXPIRED', 'That code has expired or had too many tries. Ask for a new one.');
    }
    if (attempt.codeHash !== (await codeHash(email, code))) {
      const left = LIMITS.codeAttempts - attempt.attempts;
      throw new AppError(
        400,
        'CODE_WRONG',
        left > 0
          ? `That code isn't right. ${left} ${left === 1 ? 'try' : 'tries'} left.`
          : 'Wrong code. Ask for a new one.',
      );
    }

    const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);
    if (user) {
      if (user.isBanned) throw new AppError(403, 'BANNED', 'This account has been blocked.');
      const token = randomToken();
      await db.batch([
        db
          .insert(sessions)
          .values({ id: crypto.randomUUID(), userId: user.id, tokenHash: await sha256(token), createdAt: now }),
        db.delete(emailCodes).where(eq(emailCodes.email, email)),
      ]);
      return ok(c, { status: 'signed_in' as const, token, user: publicUser(user) });
    }

    const ticket = randomToken();
    await db
      .update(emailCodes)
      .set({ codeHash: USED, ticketHash: await sha256(ticket), expiresAt: now + TICKET_TTL_MS })
      .where(eq(emailCodes.email, email));
    return ok(c, { status: 'new_account' as const, ticket });
  });
