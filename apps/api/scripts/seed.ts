// Launch snapshot: ~45 trees across Gujarat over the last 3 days, by flagged seed accounts
// (is_seed = 1, removable with POST /admin/seed/purge), plus the creator's own account.
// Tips describe public places only. Run once: pnpm --filter @lilotri/api db:seed
import { createClient } from '@libsql/client';
import { AVATARS, dayKey, POINTS, SPECIES, type Species } from '@lilotri/shared';
import { count, eq, sql } from 'drizzle-orm';
import { makeDb } from '../src/db/client';
import { events, trees, users, waters } from '../src/db/schema';

const db = makeDb(createClient({ url: process.env.TURSO_URL ?? 'file:local.db', authToken: process.env.TURSO_TOKEN }));

type Spot = [lng: number, lat: number, city: string, area: string, note: string | null];
const SPOTS: Spot[] = [
  [72.7955, 21.1975, 'Surat', 'Adajan', 'Best evening breeze on the riverfront walk. Come water it!'],
  [72.8834, 21.2357, 'Surat', 'Mota Varachha', 'Sudama Chowk garden gets lively after sunset.'],
  [72.7706, 21.1418, 'Surat', 'Vesu', null],
  [72.773, 21.193, 'Surat', 'Pal', 'Wide roads here, good for an early cycle ride.'],
  [72.809, 21.178, 'Surat', 'Athwa', null],
  [72.7128, 21.0796, 'Surat', 'Dumas', 'Dumas beach at sunset, carry a jacket in winter.'],
  [72.827, 21.192, 'Surat', 'Gopi Talav', 'Lake walk is lit up nicely at night.'],
  [72.83, 21.228, 'Surat', 'Katargam', null],
  [72.788, 21.159, 'Surat', 'Piplod', null],
  [72.5772, 23.03, 'Ahmedabad', 'Riverfront', 'Sabarmati riverfront at sunrise is unreal.'],
  [72.51, 23.012, 'Ahmedabad', 'Prahlad Nagar', 'The garden here is quiet on weekday mornings.'],
  [72.56, 23.025, 'Ahmedabad', 'Navrangpura', null],
  [72.6, 23.006, 'Ahmedabad', 'Kankaria', 'Kankaria lake loop is about 2.5 km, nice for a walk.'],
  [72.529, 23.039, 'Ahmedabad', 'Vastrapur', null],
  [72.499, 23.041, 'Ahmedabad', 'Bodakdev', null],
  [72.507, 23.05, 'Ahmedabad', 'Thaltej', null],
  [72.603, 22.996, 'Ahmedabad', 'Maninagar', null],
  [72.466, 23.033, 'Ahmedabad', 'Bopal', null],
  [72.65, 23.22, 'Gandhinagar', 'Sector 21', 'Wide footpaths, nice for a walk.'],
  [72.663, 23.191, 'Gandhinagar', 'Indroda', 'Indroda park has a lot of shade in the afternoon.'],
  [72.674, 23.23, 'Gandhinagar', 'Sector 20', null],
  [73.19, 22.311, 'Vadodara', 'Sayaji Baug', 'Toy train ride inside the garden.'],
  [73.17, 22.31, 'Vadodara', 'Alkapuri', null],
  [73.205, 22.3, 'Vadodara', 'Sursagar', 'Sursagar lake looks great in the evening.'],
  [73.195, 22.294, 'Vadodara', 'Raopura', null],
  [70.8, 22.3, 'Rajkot', 'Race Course', 'Evening walk crowd here is friendly.'],
  [70.77, 22.28, 'Rajkot', 'Kalawad Road', null],
  [70.855, 22.292, 'Rajkot', 'Lal Pari', null],
  [70.067, 22.466, 'Jamnagar', 'Lakhota', 'Lakhota lake has a great walking ring.'],
  [72.15, 21.764, 'Bhavnagar', 'Victoria Park', 'A real forest trail inside the city.'],
  [72.13, 21.746, 'Bhavnagar', 'Bor Talav', null],
  [69.669, 23.25, 'Bhuj', 'Hamirsar', 'Hamirsar lake at dusk is peaceful.'],
  [70.471, 21.522, 'Junagadh', 'Uparkot', 'Start the Girnar climb before 5 am.'],
  [72.95, 22.556, 'Anand', 'Vallabh Vidyanagar', null],
  [72.9, 20.6, 'Valsad', 'Tithal', 'Black sand beach, go at sunset.'],
  [72.952, 20.947, 'Navsari', 'Navsari', null],
  [72.388, 23.588, 'Mehsana', 'Mehsana', null],
  [69.605, 21.642, 'Porbandar', 'Chowpatty', 'Sea-face walk is breezy all year.'],
  [68.968, 22.24, 'Dwarka', 'Dwarka', null],
  [70.401, 20.888, 'Somnath', 'Somnath', 'The evening light show by the sea is worth staying for.'],
  [73.719, 21.838, 'Kevadia', 'Ekta Nagar', null],
  [70.837, 22.817, 'Morbi', 'Morbi', null],
  [72.981, 21.705, 'Bharuch', 'Bharuch', null],
  [73.75, 20.575, 'Saputara', 'Saputara', 'Monsoon here is pure green.'],
  [72.102, 23.859, 'Patan', 'Rani ki Vav', 'Go early, the stepwell is cooler in the morning.'],
];

const SEED_NAMES = [
  'kite_runner',
  'riya.s',
  'surti_dhruv',
  'chai_lover',
  'aman_k',
  'neha.p',
  'vivek_b',
  'karan_r',
  'meera_j',
  'dev_bhav',
  'kutchi_k',
  'sea_breeze',
  'student_ak',
  'garba_night',
  'monsoon_mood',
  'green_rajkot',
];

const DAY_MS = 86_400_000;
let rng = 42;
const rand = () => {
  rng = (rng * 16807) % 2147483647;
  return rng / 2147483647;
};
const pick = <T>(xs: readonly T[]) => xs[Math.floor(rand() * xs.length)]!;

async function main() {
  const [existing] = await db.select({ n: count() }).from(trees);
  if ((existing?.n ?? 0) > 0) {
    console.log('Trees already exist, seed skipped.');
    return;
  }
  const now = Date.now();
  const ids = new Map<string, string>();
  const points = new Map<string, number>();

  // Creator: a real account, not a seed one. Signs in with an emailed code to CREATOR_EMAIL.
  const creatorId = crypto.randomUUID();
  const creatorEmail = process.env.CREATOR_EMAIL?.trim().toLowerCase() || null;
  await db.insert(users).values({
    id: creatorId,
    username: 'Jainil Moradia',
    usernameKey: 'jainil moradia',
    avatar: 'kite',
    email: creatorEmail,
    isCreator: true,
    createdAt: now - 4 * DAY_MS,
    updatedAt: now,
  });
  ids.set('Jainil Moradia', creatorId);

  for (const name of SEED_NAMES) {
    const id = crypto.randomUUID();
    ids.set(name, id);
    await db.insert(users).values({
      id,
      username: name,
      usernameKey: name.toLowerCase(),
      avatar: pick(AVATARS),
      isSeed: true,
      createdAt: now - 3 * DAY_MS - Math.floor(rand() * DAY_MS),
      updatedAt: now,
    });
  }

  // One tree per user per day: spread spots over 3 days round-robin.
  const planted: { id: string; owner: string; city: string; area: string; species: Species; at: number }[] = [];
  // The creator's tree is the first; seed users take the rest, one per day, so today stays free for him.
  const sinceMidnightIst = (now + 330 * 60_000) % DAY_MS;
  SPOTS.forEach(([, , city, area], i) => {
    const owner = i === 0 ? 'Jainil Moradia' : SEED_NAMES[(i - 1) % SEED_NAMES.length]!;
    const daysAgo = i === 0 ? 2 : 2 - (Math.floor((i - 1) / SEED_NAMES.length) % 3); // 2, 1, 0 days ago
    const at = now - daysAgo * DAY_MS - Math.floor(rand() * Math.min(8 * 3_600_000, sinceMidnightIst));
    const species = i === 0 ? 'gulmohar' : pick(SPECIES);
    planted.push({ id: crypto.randomUUID(), owner, city, area, species, at });
    points.set(owner, (points.get(owner) ?? 0) + POINTS.plant);
  });
  await db.batch([
    db.insert(trees).values(
      planted.map((t, i) => {
        const [lng, lat, , , note] = SPOTS[i]!;
        return {
          id: t.id,
          userId: ids.get(t.owner)!,
          species: t.species,
          lat,
          lng,
          city: t.city,
          area: t.area,
          note,
          plantedAt: t.at,
          day: dayKey(t.at),
          isSeed: t.owner !== 'Jainil Moradia',
        };
      }),
    ),
    db.insert(events).values(
      planted.map((t) => ({
        id: crypto.randomUUID(),
        type: 'plant' as const,
        actor: t.owner,
        userId: ids.get(t.owner)!,
        treeId: t.id,
        species: t.species,
        city: t.city,
        area: t.area,
        createdAt: t.at,
      })),
    ),
  ]);

  // Seed waters: each seed user waters up to 2 other trees per day.
  const waterRows: (typeof waters.$inferInsert)[] = [];
  const counts = new Map<string, { n: number; last: number }>();
  for (const name of SEED_NAMES) {
    for (let d = 2; d >= 0; d--) {
      const used = new Set<string>();
      for (let k = 0; k < 2; k++) {
        const tree = pick(planted);
        const at = Math.min(now - 60_000, now - d * DAY_MS + Math.floor(rand() * 10 * 3_600_000));
        if (tree.owner === name || used.has(tree.id) || tree.at > at) continue;
        used.add(tree.id);
        waterRows.push({
          id: crypto.randomUUID(),
          treeId: tree.id,
          userId: ids.get(name)!,
          day: dayKey(at),
          createdAt: at,
        });
        const c = counts.get(tree.id) ?? { n: 0, last: 0 };
        counts.set(tree.id, { n: c.n + 1, last: Math.max(c.last, at) });
        points.set(name, (points.get(name) ?? 0) + POINTS.waterOther);
        points.set(tree.owner, (points.get(tree.owner) ?? 0) + POINTS.receiveWater);
      }
    }
  }
  if (waterRows.length) {
    await db.insert(waters).values(waterRows);
    await db.insert(events).values(
      waterRows.map((w) => {
        const t = planted.find((p) => p.id === w.treeId)!;
        const actor = [...ids].find(([, id]) => id === w.userId)![0];
        return {
          id: crypto.randomUUID(),
          type: 'water' as const,
          actor,
          userId: w.userId,
          treeId: t.id,
          species: t.species,
          city: t.city,
          area: t.area,
          createdAt: w.createdAt,
        };
      }),
    );
  }
  for (const [treeId, c] of counts) {
    await db.update(trees).set({ waterCount: c.n, lastWateredAt: c.last }).where(eq(trees.id, treeId));
  }
  for (const [name, p] of points) {
    await db
      .update(users)
      .set({ points: sql`${p}` })
      .where(eq(users.id, ids.get(name)!));
  }

  console.log(`Seeded ${planted.length} trees, ${waterRows.length} waters, ${SEED_NAMES.length} seed users.`);
  console.log(
    creatorEmail ? `Creator signs in with ${creatorEmail}.` : 'Set CREATOR_EMAIL to let the creator account sign in.',
  );
}

main().then(
  () => process.exit(0),
  (err) => {
    console.error(err);
    process.exit(1);
  },
);
