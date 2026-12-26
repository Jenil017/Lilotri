# Progress

## 2026-12-26
- Built `apps/web`: desktop sidebar layout, phone map + dock + sheet, plant flow (location first, then pin; immutable), onboarding with growth preview and one-time recovery code, tree detail with water + comments + report, leaderboards (cities / areas / people), activity feed + ticker, Me panel with notifications and profile edit, share card, `?tree=` deep links, "My tree" from `/me.latestTree` (was broken in the prototype).
- Motion: sheet slide + drag-to-close, panel cross-fade, plant burst (ring + leaves + sprout), water drops + ripple + points, ticker slide, stats count-up, goal bar fill, tab pill, selected-tree ring. All respect reduced motion.
- Fixed: validation hook typing, missing import in trees route, typed `/search` through the edge cache, seed purge now removes comments, reports and notifications.
- Gates: typecheck ✓ (3 packages), Biome ✓ (0 issues), API worker bundle ✓, `next build` ✓.
- Migration SQL generated: `apps/api/drizzle/0000_pink_serpent_society.sql`. Not applied.

## Run 2 (same day): local DB + smoke test
- Migrated and seeded `apps/api/local.db` (45 trees, 60 waters, 16 seed users + creator).
- API smoke ✓: join 201, duplicate name 409, outside Gujarat 400, plant 201, second plant 429, no session 401, water ×3 ✓, same tree twice 409, 4th water 429, comment 201, fast comment 429, `/me` latestTree ✓.
- Browser ✓ (390×844, 360×700, 1280×800): map + clusters + sprites, tree sheet via `?tree=`, desktop sidebar, plant → zoom guard → join → recovery code → planted, counters + ticker update.
- Fixed while running: blank map (worker URL + CSS layer), rural planting refused (reverse radius), shop name as area, plant button below the fold on short phones (sticky).
- Local test accounts `smoke_test` and `desk_test` (+2 trees) are in local.db only.
- Not seen: animations (headless browser runs with reduced motion), real GPS path, share sheet on a phone.

## Run 3: desktop to reference layout
- Three-column desktop per owner's reference; search in top bar; map fits Gujarat bounds at any size.
- Fixed: sidebar sideways scroll (fieldset min-width), invisible comment Post button (variant class conflict).
- Checked at 1440, 1280, 1100 px: no horizontal overflow.

## Milestones (plan.md §11 is the plan of record)
| # | Milestone | Status |
|---|---|---|
| 1 | Brand, logo, UI prototype | done (`design/`) |
| 2 | Monorepo, shared rules, API | done |
| 3 | Web app | done, not yet run against a live DB |
| 4 | Migrate + seed local DB, smoke test | done |
| 5 | Turso + Worker + Vercel deploy | pending |
| 6 | Turnstile, Workers rate-limit binding | pending |
| 7+ | Live feed (Durable Object), Blender sprites, bot, chat | phase 2 |
