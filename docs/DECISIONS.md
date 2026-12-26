# Decisions

Newest first. Each: decision · why · trade-off.

**2026-12-26 · Goal has a deadline: 2 Apr 2027 (97 days from today), shown as "N days left"** on the stats card and chip. Owner asked for 97 days; the date is `GOAL_DEADLINE` in shared. Counted in IST days; hidden from the deadline day on.

**2026-12-26 · Area names from India Post PIN codes.** OSM has no boundary, node or search hit for many Indian suburbs (Mota Varachha), so Photon/Nominatim returned talukas ("Adajan Taluka") as city and area. Now: city = PIN's district (never a taluka); area = named OSM place (villages) → the PIN's only/head post office → OSM locality → first sub post office → city. Source: api.postalpincode.in (free, no key), one uncached call per planting. Trade-off: PINs with several offices may name a neighbouring area; the service is unofficial, so failures fall back to OSM fields.

**2026-12-26 · Tree locations stored coarse (~150 m), never exact.** Owner's choice (option A) after flagging that exact GPS pins plus names reveal homes. Server snaps each new tree into a ~150 m cell and adds a fixed nudge derived from the tree id (max ~170 m from the real spot; no stacking; can't be averaged back). Exact point only lives in the request. Trade-off: pins are street-block accurate; fine for a virtual tree. Older local trees keep exact points until re-coarsened.

**2026-12-26 · Reverse geocode falls back to Nominatim** when Photon refuses Worker IPs ("Map lookup is busy" in production). Nominatim gives city-level area only; Photon stays first.

**2026-12-26 · Comment ⋯ menu: react, reply, edit, delete, report.** Owner's choices: 5 fixed reactions (🌱 ❤️ 👏 😂 🙏), one per person per comment, can't react to your own; replies one level deep (replying to a reply attaches to its top comment and prefills @name), replied-to person gets a `reply` notification; author may edit for 15 min ("edited" shown, abuse filter re-runs) and delete anytime. Delete is soft: text cleared, kept only as "Comment deleted" above its replies. Menu is a native top-layer popover so the panel's scroll can't clip it. Migration 0003 (additive).

**2026-12-26 · Sign-in email is table-based HTML with the logo as a hosted PNG** (`/email-logo.png` on the web origin). Gmail blocks SVG, data: URIs and localhost images, so local sends show a green badge instead.

**2026-12-26 · Email + 6-digit code (Brevo) replaces recovery codes; required at join.** Owner's choice. Flow: `/auth/email/start` → `/auth/email/verify` (existing email signs the device in; new email gets a one-time sign-up ticket, 30 min) → `POST /users {ticket, …}`. Codes: hashed with the email, 10 min, 5 tries (counted atomically), 60 s resend gap, 5 sends/hour per email. Same response whether or not an account exists. Email never returned by the API. Seed accounts have no email; creator email from `CREATOR_EMAIL`. Supersedes the recovery-code decision below.

**2026-12-26 · Sessions table, long-lived device token per device.** Owner's choice over access + refresh tokens. One hashed token per signed-in device, so signing in on a new phone doesn't sign out the old one; `/me/logout` removes only this device. Migration 0001 copied existing tokens into `sessions`.

**2026-12-26 · Desktop "Locate me" removed at owner's request**; phones keep the locate button.

**2026-12-26 · Reverse geocode uses a 5 km radius; a POI's own name is never the area.** Rural points returned no Photon feature (so planting in villages was refused), and a point near a mall got the area "D-Mart". Area falls back locality → district → named place → street → city/taluka.

**2026-12-26 · MapLibre worker served from `public/`, MapLibre CSS in `layer(base)`.** Turbopack moves maplibre into a chunk so its sibling worker URL breaks (`pnpm copy-worker` runs before dev/build). Unlayered MapLibre CSS beat Tailwind utilities and collapsed the map to 0 px.

**2026-12-26 · drizzle-kit uses the `sqlite` dialect for `file:` URLs**, `turso` otherwise (turso dialect demands a token).

**2026-12-26 · No foreign-key constraints; explicit dependants in admin purge.** FK enforcement differs between a local libsql file (off unless PRAGMA) and Turso. Integrity is kept by the routes and by `/admin/seed/purge` deleting reports, comments, notifications, waters and events before trees and users. Revisit if a second delete path appears.

**2026-12-26 · Planting asks for location first, then falls back to a draggable map pin.** User request. GPS lands the pin; the person can still nudge the map before confirming because phone GPS is often 20–50 m off. Planting below zoom 15 first zooms in.

**2026-12-26 · Trees are immutable once planted.** User request. No move/edit endpoint exists; only admin soft-delete (`deleted_at`).

**2026-12-26 · Desktop = top bar + stats column + map card + context panel (owner's reference image); phone = full-screen map + dock + bottom sheet.** ≥1280px: left column (stats, leaderboard top 3, live activity), map card, 380px right panel (tree / plant / join / you). 1024–1279px: left column folds into Activity/Leaders/You tabs in the right panel. Layout branches in JS (`useIsDesktop`, `useIsWide`) because the panels are stateful.

**2026-12-26 · Anonymous device token + recovery code instead of access/refresh JWTs.** Engineer-mode default is JWT access + refresh. Lilotri has no email/password, so a 32-byte random bearer token (hash stored) plus a one-time recovery code is the simpler fit. Trade-off: a lost device without the code loses the account.

**2026-12-26 · ERP defaults not applied** (master config, single dashboard, table column pickers, infinite-scroll tables). This is a consumer map app, not an ERP. Lists are short (30 events, top-100 boards).

**2026-12-26 · Gujarat check = bbox pre-check + Photon reverse-geocoded `state`.** No polygon data to ship or maintain. Trade-off: Photon outage blocks planting (503 with a clear message).

**2026-12-26 · Local dev API runs on Node with a libsql file.** Turso CLI / Docker unavailable. Same `createApp()` serves the Worker in production.

**2026-12-26 · Procedural SVG sprites until Blender renders exist.** `lib/sprites.ts` is the only place to swap.

**2026-12-26 · Activity by 30 s polling.** Durable Object WebSocket push deferred to phase 2.

**Earlier (plan.md) · Seed accounts with conditions.** Owner insisted on a launch seed (40–50 trees over 3 days). Conditions: `is_seed` flag, purge endpoint, real public places only, no fake business reviews, seed accounts never comment or chat with real users; hidden from people leaderboard after 50 real users.

**Earlier (plan.md) · MapLibre + OpenFreeMap over Leaflet + OSM tiles.** OSM tile usage policy, raster blur, clustering plugin. Vector tiles are free and keyless.
