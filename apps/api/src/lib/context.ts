import type { ApiError } from '@lilotri/shared';
import type { Context } from 'hono';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import type { Db } from '../db/client';
import type { users } from '../db/schema';

export type Bindings = {
  TURSO_URL?: string;
  TURSO_TOKEN?: string;
  WEB_ORIGINS?: string;
  ADMIN_SECRET?: string;
  TELEGRAM_BOT_TOKEN?: string;
  TELEGRAM_CHAT_ID?: string;
  BREVO_API_KEY?: string;
  MAIL_FROM?: string; // a sender verified in Brevo
  /** Local dev only: print sign-in codes to the console when mail is not configured. */
  DEV_MAIL_LOG?: string;
};

export type User = typeof users.$inferSelect;

export type AppEnv = {
  Bindings: Bindings;
  Variables: { db: Db; user: User | null };
};

export class AppError extends Error {
  constructor(
    readonly status: ContentfulStatusCode,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export const ok = <T>(c: Context<AppEnv>, data: T, status: 200 | 201 = 200) =>
  c.json({ ok: true as const, data }, status);

export const fail = (c: Context, status: ContentfulStatusCode, error: ApiError) =>
  c.json({ ok: false as const, error }, status);

/** Run work after the response where the runtime allows it (Workers), else fire and forget. */
export function background(c: Context, work: Promise<unknown>) {
  const guarded = work.catch((err) => console.error('background task failed', err));
  try {
    c.executionCtx.waitUntil(guarded);
  } catch {
    // Node dev server has no execution context; the promise still runs.
  }
}

const errorText = (e: unknown): string => (e instanceof Error ? `${e.message} ${errorText(e.cause)}` : '');

/** True for a UNIQUE violation; pass `column` (e.g. 'users.email') to know which constraint fired. */
export function isUniqueViolation(err: unknown, column?: string): boolean {
  const text = errorText(err);
  return text.includes('UNIQUE constraint failed') && (!column || text.includes(column));
}
