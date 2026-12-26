# Lilotri (લીલોતરી): product requirements

Full vision and rationale: [plan.md](plan.md). This file is the short, current contract.

## Who and why
Young Gujaratis from the state's Reddit / Instagram communities, mostly on phones. The goal is daily return visits and neighbours noticing each other on a real map of Gujarat. No ads, ever. English only.

## MVP features (built)
| # | Feature | Rule |
|---|---|---|
| 1 | Real map of Gujarat | MapLibre + OpenFreeMap, clustered trees, species × stage sprites, thirsty look after 5 days unwatered |
| 2 | Plant | 1 tree per person per IST day, inside Gujarat (bbox + reverse-geocoded state). Location asked first; if refused, the person drags the map under a pin. **Planted trees can never be moved or edited.** |
| 3 | Water | Any tree, 3 waters per day, once per tree per day. +3 pts for watering others, +2 to the owner, 0 for your own |
| 4 | Growth | Growth points = days alive + waters; stages at 0 / 3 / 8 / 15 (seed, sapling, young, full) |
| 5 | Tips + comments | Optional tip (140) when planting; comments (280), 10 s gap; ⋯ menu per comment: 5 reactions, one-level replies, edit (15 min) and delete for the author, report for others; abuse filter at write time, 3 reports hide a comment and alert the admin |
| 6 | Leaderboards | Cities, areas within a city, people (top 100). Seed accounts drop out once 50+ real people join |
| 7 | Live activity | Latest 30 events, polled every 30 s; rotating ticker on the map |
| 8 | Me | Name + preset avatar (editable), points, totals, notifications for waters / comments on your trees, "show my latest tree" |
| 9 | Accounts | Email + 6-digit code (Brevo), no password. Required at join; same flow signs in on a new device. Name + preset avatar public; email and gender stored, never shown |
| 10 | Share | Portrait share card drawn in the browser; system share sheet, else link copy. `?tree=<id>` deep links |
| 11 | Goal counter | Trees vs next goal (100, 250, 500, 1000, …). Donation goal: "announced soon" (TBD) |

## Out of scope for this release
Live chat, WebSocket push, weather/news bot, Turnstile, Blender sprites, seasonal events (see plan.md phase 2).

## Open
- Donation goal and partner: TBD.
- Production domain: `lilotri.vercel.app` assumed.
