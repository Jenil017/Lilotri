# Lilotri (લીલોતરી) — Plan

> Plant one tree a day on the map of Gujarat. Water your neighbours' trees. Leave a local tip. Watch your city turn green.

Status: planning · Owner: Jainil Moradia · Last updated: 2026-12-26

---

## 1. Why

Gujarati online communities (Reddit, Quora) have people but little interaction. Lilotri gives them a shared, playful map where every action is visible to others: plant, water, comment, compete city vs city. It is a community toy, not a game. No ads, ever.

## 2. Decisions (locked)

    - Scope: all of Gujarat. Launch posts across Gujarati city subreddits/communities.
    - Language: English only.
    - Map: 2D, Google-Maps-like zoom/pan, OSM data via OpenFreeMap tiles (free, no key). No shop/POI labels needed.
    - Search: Photon (search-as-you-type), results cached in the Worker.
    - Trees: 5 species — Neem, Mango, Banyan, Gulmohar, Ashoka. 3D look via CC0 low-poly models rendered to WebP sprites.
    - Limits: 1 plant/day, 3 waters/day per user. Any tree can be watered.
    - Identity: anonymous username (changeable) + preset SVG avatar. No image upload. Gender optional, stored, never shown.
    - Creator: "Jainil Moradia (creator)" shown openly on his plants, waters, comments.
    - Moderation: filter at write time + report button + rate limit. No 24h-delay cleanup as primary defence.
    - Goal counter: shown, reward "announced soon" (TBD later).
    - Hosting: frontend on Vercel (`lilotri.vercel.app`), API on Cloudflare Workers. Free tiers only.

## 3. MVP features

### 3.1 Map

    - MapLibre GL JS + OpenFreeMap vector style, bounded to Gujarat (`maxBounds`).
    - Trees as sprites; native GeoJSON clustering with count badge when zoomed out.
    - Search box (Photon, biased to Gujarat bbox) → fly to area.
    - "Find my tree" button.
    - Tap tree → card: species, stage, age, owner username + avatar, area, tip note, waters count, comments.

### 3.2 Plant (1/day)

    - Ask browser GPS only to centre the map; user drops the pin (manual pick is the fallback and the default).
    - Warning: "Don't plant at your home — pick a public place."
    - Server rejects points outside the Gujarat polygon.
    - Reverse geocode (Photon) at plant time → store `city` + `area`.
    - Optional tip note (max 140 chars), filtered.
    - First plant only: onboarding → pick species → growth preview (seed → full tree animation) → username, avatar, optional gender → plant → share card.

### 3.3 Water (3/day)

    - Any tree, max once per tree per day per user.
    - Owner notified in-app: "Riya from Mota Varachha watered your tree at VIP Circle". Waterer shown at **area level only**, never exact location.

### 3.4 Growth rules

    - Growth points = days alive + waters received.
    - Stages: seed (0) → sapling (3) → young (8) → full (15).
    - Wilted overlay if no water for 5 days; any water revives it. Trees never die.
    - Computed on read from `planted_at`, `water_count`, `last_watered_at` — no cron needed.

### 3.5 Points

    - Plant +10 · water someone else's tree +3 · your tree receives water +2 · watering own tree +0.

### 3.6 Comments on trees

    - Thread under each tree's tip. Max 280 chars. 1 comment / 10 s per user.
    - Report button; 3 reports → auto-hidden + Telegram alert to admin.

### 3.7 Leaderboards

    - Cities (trees, waters), areas within a city, users top 100 (trees, waters, points, joined date).
    - Seed accounts excluded once real users \> 50 (flag, see §7).

### 3.8 Live activity

    - Ticker: "a tree was watered in Pal · 3 min ago".
    - Header counters: planted · cities · in bloom · next milestone "238 to go 🎯".
    - Pushed over one WebSocket from a Durable Object (hibernation API, free plan).

### 3.9 Share card

    - After plant: card image "I planted a Neem in Adajan, Surat · lilotri.vercel.app".
    - Generated client-side on `<canvas>` → Web Share API (file) with download fallback. No server cost.

### 3.10 Lilotri Bot 🤖 (labelled bot)

    - MVP: daily weather post for major cities (Open-Meteo, free) via Cron Trigger 07:00 IST into the activity feed.
    - Phase 2: news (see §9).

## 4. Architecture

```
Browser (Next.js on Vercel)
  ├─ MapLibre ← OpenFreeMap tiles
  ├─ REST  → Hono Worker (api.*.workers.dev)
  └─ WS    → Durable Object "Feed" (activity, later chat)
Hono Worker
  ├─ Turso (libSQL) via Drizzle
  ├─ Photon (search / reverse geocode), cached with Cache API
  ├─ Turnstile verify (plant, water, comment)
  ├─ Cron: weather bot, hidden-comment purge
  └─ Telegram Bot API (admin alerts)
```

    - Repo: `D:\lilotri` pnpm workspace — `apps/web` (Next.js + Tailwind + TS), `apps/api` (Hono + Drizzle), `docs/`.
    - API types shared via Hono RPC client (`hc`) — no duplicate types.
    - Auth: random 32-byte device token, stored in `localStorage`, sent as `Authorization: Bearer`. DB stores SHA-256 hash only. Recovery code shown once at signup (lose device = use code).
    - CORS: allow only the Vercel origin.
    - Tree data: map loads trees for the viewport bbox (`GET /trees?bbox=`), edge-cached 30 s. Ceiling: fine to \~50k trees; switch to vector tiles (PMTiles on R2) beyond that.

## 5. Data model (Drizzle / Turso)

    - `users` — id, username (unique), avatar\_id, gender (nullable), token\_hash, recovery\_hash, points, is\_seed, is\_creator, is\_banned, created\_at
    - `trees` — id, user\_id, species, lat, lng, city, area, note, water\_count, last\_watered\_at, planted\_at, is\_seed
    - `waters` — id, tree\_id, user\_id, created\_at · unique(tree\_id, user\_id, day)
    - `comments` — id, tree\_id, user\_id, body, report\_count, hidden, created\_at
    - `reports` — comment\_id, user\_id · unique pair
    - `notifications` — id, user\_id, type, payload, read, created\_at
    - `events` — id, type, city, area, text, created\_at (feed + bot posts)
    - Indexes: trees(lat,lng), trees(city,area), trees(user\_id), waters(tree\_id), comments(tree\_id,created\_at), notifications(user\_id,read).
    - Daily limits enforced in a transaction (count today's rows, insert).

## 6. API (REST, zod-validated, consistent `{ ok, data | error }`)

    - `POST /users` create (username, avatar, gender?) → token + recovery code
    - `PATCH /me` change username/avatar · `POST /recover`
    - `GET /trees?bbox=` · `GET /trees/:id` · `POST /trees` (Turnstile)
    - `POST /trees/:id/water` (Turnstile)
    - `GET /trees/:id/comments?cursor=` · `POST /trees/:id/comments` (Turnstile) · `POST /comments/:id/report`
    - `GET /leaderboard/cities` · `/leaderboard/areas?city=` · `/leaderboard/users`
    - `GET /stats` · `GET /me/notifications`
    - `GET /search?q=` (Photon proxy, cached)
    - Admin (secret header): `DELETE /admin/comments/:id`, `POST /admin/ban/:userId`, `POST /admin/seed/purge`

## 7. Seed data (launch snapshot)

    - 40–50 trees across Ahmedabad, Surat, Vadodara, Rajkot, Gandhinagar, Bhavnagar, Jamnagar etc., spread over the last 3 days (backdated `planted_at`), with some waters.
    - Seed users flagged `is_seed = true`. One admin command purges or hides them; auto-excluded from leaderboards after 50 real users.
    - Tips must be genuine places Jainil/friends know. No fabricated praise or complaints about named businesses.
    - Seed accounts never post comments or chat replying to real users. Static snapshot only.
    - Creator account plants openly as "Jainil Moradia (creator)".

## 8. Moderation \& security

    - Word filter on write: English + Hindi + Gujarati, including romanised forms; normalise leetspeak/repeated letters. Applies to usernames, notes, comments.
    - Rate limits: comments 1/10 s; plant/water by daily DB limits; IP rate limit via Workers rate-limiting binding.
    - Turnstile on all writes (blocks incognito multi-account spam).
    - Reports: 3 unique reports → hidden + Telegram alert. Admin can delete/ban.
    - Cron: purge hidden comments older than 7 days.
    - Output: React escapes by default; no `dangerouslySetInnerHTML`. Secure headers on Vercel + Worker.
    - Privacy: no exact location next to waterer; gender never exposed via API; no IP stored beyond rate-limit window.

## 9. Phase 2 (after launch, by demand)

    - Live chat (same Durable Object; enable when \~30+ concurrent users). Same filter + reports.
    - News bot: Gujarati news RSS (headline + link only) → Gemini free tier / Workers AI extracts city → pin on map.
    - Seasonal events: Uttarayan kites, Navratri lights, Monsoon.
    - Area-level tree tips search ("cafes near me").
    - Web push notifications.
    - Goal reward announcement + real plantation drive / meetup.
    - Custom domain if traction.

## 10. Art pipeline

    - Source CC0 low-poly trees (Kenney Nature Kit, Poly Pizza). Pick 5 closest silhouettes, retint per species (Gulmohar red canopy, Mango dark green, etc.).
    - Blender script: fixed 3/4 isometric camera, soft light, transparent bg → 4 stages (scale + model variant) + wilted variant per species → 256 px WebP. 25 images total.
    - \~15 avatar SVGs (Gujarati motifs: kite, diya, chai, garba, lion, peacock…), hand-made SVG.
    - `CREDITS.md` lists every model source/licence.

## 11. Milestones

    1. Repo + workspace + Turso schema     + Hono skeleton → verify: typecheck, lint, build pass; `wrangler dev` responds `/stats`.
    2. Map: MapLibre + OpenFreeMap + Gujarat bounds + search → verify: search "VIP Circle Surat" flies there on mobile.
    3. Users + plant flow + Gujarat polygon check → verify: plant inside Gujarat ok; outside rejected 400; 2nd plant same day rejected 429.
    4. Water + growth + notifications → verify: water limit 3/day; stage changes with backdated data; wilted after 5 days.
    5. Comments + filter + reports + Telegram → verify: abusive word blocked; 3 reports hide comment and alert arrives.
    6. Leaderboards + stats + live ticker (Durable Object) → verify: plant in tab A shows in tab B ticker.
    7. Share card + onboarding preview → verify: share sheet on Android Chrome.
    8. Art sprites + avatars → verify: 25 sprites load, total \< 1 MB.
    9. Weather bot cron + seed script → verify: purge command removes all seed rows.
    10. Deploy (Vercel + Worker) → smoke test on 2 phones → launch posts.

## 12. Open items

    - Goal reward (TBD).
    - Seed tip list: 40–50 real places across cities (Jainil).
    - Accounts needed: Vercel, Cloudflare, Turso, Turnstile site key, Telegram bot.
    - Check `lilotri.vercel.app` availability; backup `lilotri-gujarat`.
    - Free-tier watch: Workers 100k req/day, Turso row reads, Photon fair use.
