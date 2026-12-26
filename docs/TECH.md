# Tech

## Layout
```
apps/web      Next.js 16 (App Router, static) + Tailwind 4 + MapLibre + motion + TanStack Query   → Vercel
apps/api      Hono 5 on Cloudflare Workers (src/worker.ts) or Node for dev (src/dev.ts) + Drizzle → Turso
packages/shared  zod schemas, limits, growth rules, types used by both sides
```
The web client is typed from the API via Hono RPC (`AppType`); every response is `{ ok, data } | { ok: false, error: { code, message } }` and read through `unwrap()` / `humanizeError()` in `apps/web/lib/api.ts`.

## Commands (root)
| Command | What |
|---|---|
| `pnpm install` | install |
| `pnpm dev:api` | API on http://localhost:8787 against `apps/api/local.db` |
| `pnpm dev:web` | web on http://localhost:3000 |
| `pnpm typecheck` / `pnpm lint` / `pnpm build` | gates (build = worker bundle via esbuild + `next build`) |
| `pnpm --filter @lilotri/api db:generate` | write migration SQL from `src/db/schema.ts` |
| `pnpm --filter @lilotri/api db:migrate` | apply migrations to `TURSO_URL` (**ask first**) |
| `pnpm --filter @lilotri/api db:seed` | launch seed (skips if trees exist); prints the creator recovery code once |

## Environment
API (`apps/api/.env` locally, Worker vars/secrets in prod):
| Name | Where | Notes |
|---|---|---|
| `TURSO_URL` | secret | `file:local.db` locally |
| `TURSO_TOKEN` | secret | prod only |
| `WEB_ORIGINS` | var | comma list for CORS |
| `ADMIN_SECRET` | secret | `X-Admin-Secret` for `/admin/*` |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` | secret | optional moderation alerts |
| `BREVO_API_KEY` | secret | Brevo transactional email; key needs only "Transactional emails" permission; Brevo IP allowlist must be off (Workers IPs change) |
| `MAIL_FROM` | secret/var | sender verified in Brevo |
| `DEV_MAIL_LOG` | local only | `1` prints sign-in codes to the console when Brevo isn't configured |
| `CREATOR_EMAIL` | seed only | email the creator account signs in with |

Production API: `https://lilotri-api.lilotri-api.workers.dev` (Worker `lilotri-api`), Turso DB `lilotri` in aws-ap-south-1. Prod values live in `apps/api/.env.production` (gitignored); secrets are pushed with `wrangler secret bulk`. CORS allows `https://lilotri.vercel.app` and, until the web is live, `http://localhost:3000`.

Web (`apps/web/.env.local`): `NEXT_PUBLIC_API_URL` (default `http://localhost:8787`).

## External services (all free, no keys)
- Tiles: OpenFreeMap `liberty` style. Fallback: MapTiler (key).
- Search + reverse geocode: Photon (komoot), Gujarat-biased, 5 s timeout, search cached 1 day at the edge.
- Reverse fallback: Nominatim (OSM). Area/city names: api.postalpincode.in (India Post PIN directory), 4 s timeout.

## Security
CSP + nosniff + referrer + permissions headers in `next.config.ts`; Hono `secureHeaders` + origin-allowlisted CORS; token stored only as SHA-256; zod on every input, re-validated server side; abuse filter on tips/comments; DB-enforced daily limits.
