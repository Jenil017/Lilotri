import { eq } from 'drizzle-orm';
import { createMiddleware } from 'hono/factory';
import { sessions, users } from '../db/schema';
import { type AppEnv, AppError } from './context';

const toHex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');

export const sha256 = async (value: string) =>
  toHex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value)));

/** 32 random bytes, base64url. Stored only as a SHA-256 hash. */
export function randomToken(bytes = 32): string {
  const raw = crypto.getRandomValues(new Uint8Array(bytes));
  return btoa(String.fromCharCode(...raw))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

/** 6-digit numeric code without modulo bias. */
export function otpCode(): string {
  const n = crypto.getRandomValues(new Uint32Array(1))[0] ?? 0;
  // 4_294_000_000 is the largest multiple of 1e6 below 2^32: reject the tail to stay uniform.
  return n >= 4_294_000_000 ? otpCode() : String(n % 1_000_000).padStart(6, '0');
}

/** Code hashes are bound to the email, so one leaked row can't be replayed for another address. */
export const codeHash = (email: string, code: string) => sha256(`${email}:${code}`);

const bearer = (header: string | undefined) => {
  const token = header?.startsWith('Bearer ') ? header.slice(7).trim() : null;
  return token && token.length <= 128 ? token : null;
};

/** Hash of the request's bearer token, or null. */
export const requestTokenHash = async (header: string | undefined) => {
  const token = bearer(header);
  return token ? sha256(token) : null;
};

/** Resolves the bearer token to a user (re-read every request, so a ban applies at once). */
export const loadUser = createMiddleware<AppEnv>(async (c, next) => {
  const hash = await requestTokenHash(c.req.header('Authorization'));
  let user = null;
  if (hash) {
    const [row] = await c.var.db
      .select({ user: users })
      .from(sessions)
      .innerJoin(users, eq(users.id, sessions.userId))
      .where(eq(sessions.tokenHash, hash))
      .limit(1);
    user = row?.user ?? null;
  }
  if (user?.isBanned) throw new AppError(403, 'BANNED', 'This account has been blocked.');
  c.set('user', user);
  await next();
});

export function requireUser(user: AppEnv['Variables']['user']) {
  if (!user) throw new AppError(401, 'NO_SESSION', 'Sign in with your email first.');
  return user;
}
