import type { AppType } from '@lilotri/api';
import type { ApiError as ApiErrorShape } from '@lilotri/shared';
import { hc } from 'hono/client';
import { getToken } from './session';

export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:8787';

export const api = hc<AppType>(API_URL, {
  headers: (): Record<string, string> => {
    const token = getToken();
    return token ? { Authorization: `Bearer ${token}` } : {};
  },
});

export class ApiError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

type Envelope = { ok: true; data: unknown } | { ok: false; error: ApiErrorShape };
type Res = { status: number; json(): Promise<unknown> };
// Distributes over the union of a route's responses (handler + validation hook + errors).
type DataOf<T> = T extends { json(): Promise<infer J> } ? (J extends { ok: true; data: infer D } ? D : never) : never;

/** Await a typed Hono client call and return its `data`, or throw an ApiError. */
export async function unwrap<T extends Res>(call: Promise<T>): Promise<DataOf<T>> {
  let res: T;
  try {
    res = await call;
  } catch {
    throw new ApiError('NETWORK', "Can't reach Lilotri. Check your connection and try again.", 0);
  }
  let body: Envelope;
  try {
    body = (await res.json()) as Envelope;
  } catch {
    throw new ApiError('SERVER', 'Something went wrong on our side. Try again.', res.status);
  }
  if (!body.ok) throw new ApiError(body.error.code, body.error.message, res.status);
  return body.data as DataOf<T>;
}

/** The one place a user-facing error message is produced. */
export function humanizeError(err: unknown): string {
  if (err instanceof ApiError) return err.message;
  return 'Something went wrong. Try again.';
}
