import type { Context } from 'hono';
import { fail } from './context';

/** zValidator hook: answer with the first readable issue instead of the raw zod dump. */
export function validationHook(
  result: { success: boolean; error?: { issues: readonly { message: string }[] } },
  c: Context,
) {
  if (!result.success) {
    const message = result.error?.issues[0]?.message ?? 'Check the form and try again.';
    return fail(c, 400, { code: 'INVALID', message });
  }
}
