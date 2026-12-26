// Launch snapshot: 50 flagged seed accounts (is_seed = 1, removable with POST /admin/seed/purge) planting
// 40 trees at well-known public places across Gujarat over the last 3 days, with waters and comments
// (~60% Gujlish, 20% Hinglish, 20% English). Seed accounts only touch seed trees, never real people's.
// Run once: pnpm --filter @lilotri/api db:seed (TURSO_URL / TURSO_TOKEN pick the database).
import { createClient } from '@libsql/client';
import { AVATARS, dayKey, POINTS, SPECIES, type Species } from '@lilotri/shared';
import { count, eq } from 'drizzle-orm';
import { makeDb } from '../src/db/client';
import { comments, events, trees, users, waters } from '../src/db/schema';
import { coarsen } from '../src/lib/geo';

const db = makeDb(createClient({ url: process.env.TURSO_URL ?? 'file:local.db', authToken: process.env.TURSO_TOKEN }));

type Spot = [lat: number, lng: number, city: string, area: string, note: string | null];
const SPOTS: Spot[] = [
  [23.03, 72.577, 'Ahmedabad', 'Riverfront', 'Sabarmati riverfront par savare chalvanu best che.'],
  [23.0063, 72.601, 'Ahmedabad', 'Kankaria', 'Kankaria lake loop is about 2.5 km, nice for a walk.'],
  [23.0607, 72.5806, 'Ahmedabad', 'Sabarmati', 'Gandhi Ashram ni bajuma, shanti vadi jagya.'],
  [23.0245, 72.5607, 'Ahmedabad', 'Navrangpura', 'Law Garden ni saanje khau gali famous che.'],
  [23.0391, 72.5256, 'Ahmedabad', 'Vastrapur', null],
  [23.1667, 72.5803, 'Gandhinagar', 'Adalaj', 'Adalaj ni vav savare thandi hoy che, jaroor jajo.'],
  [23.229, 72.6743, 'Gandhinagar', 'Sector 20', null],
  [23.1953, 72.6628, 'Gandhinagar', 'Indroda', 'Indroda park has a lot of shade in the afternoon.'],
  [21.0786, 72.7131, 'Surat', 'Dumas', 'Dumas beach at sunset, carry a jacket in winter.'],
  [21.1918, 72.8269, 'Surat', 'Gopi Talav', 'Raate lake par lighting mast lage che.'],
  [21.197, 72.795, 'Surat', 'Adajan', 'Riverfront walk par saanje saras pavan aave.'],
  [21.2318, 72.9013, 'Surat', 'Sarthana', 'Sarthana nature park bachcha o mate best.'],
  [21.1702, 72.7953, 'Surat', 'Citylight', null],
  [21.1418, 72.7706, 'Surat', 'Vesu', null],
  [21.2357, 72.8834, 'Surat', 'Mota Varachha', 'Sudama Chowk garden gets lively after sunset.'],
  [22.2939, 73.1918, 'Vadodara', 'Raopura', 'Laxmi Vilas Palace ni najik, heritage walk mate saras.'],
  [22.311, 73.19, 'Vadodara', 'Sayajigunj', 'Sayaji Baug ma toy train ride, bachcha o ne majja.'],
  [22.3005, 73.2045, 'Vadodara', 'Sursagar', 'Sursagar lake looks great in the evening.'],
  [22.3105, 73.1712, 'Vadodara', 'Alkapuri', null],
  [22.3003, 70.7978, 'Rajkot', 'Race Course', 'Saanje walk karva vala nu group ekdum friendly che.'],
  [22.3412, 70.7617, 'Rajkot', 'Ishwariya', null],
  [22.4669, 70.0602, 'Jamnagar', 'Lakhota', 'Lakhota lake has a great walking ring.'],
  [21.7616, 72.129, 'Bhavnagar', 'Victoria Park', 'A real forest trail inside the city.'],
  [21.7456, 72.1301, 'Bhavnagar', 'Bor Talav', null],
  [23.251, 69.6672, 'Bhuj', 'Hamirsar', 'Hamirsar talav saanje ekdum shant hoy.'],
  [23.837, 69.642, 'Bhuj', 'Dhordo', 'Safed Rann full moon ni raate jovo, yaadgar che.'],
  [21.523, 70.473, 'Junagadh', 'Uparkot', 'Girnar chadvu hoy to savare 5 pehla nikadjo.'],
  [20.888, 70.4013, 'Somnath', 'Somnath', 'The evening light show by the sea is worth staying for.'],
  [22.238, 68.968, 'Dwarka', 'Gomti Ghat', null],
  [21.642, 69.605, 'Porbandar', 'Chowpatty', 'Dariya kinare pavan aakhu varas saras rahe.'],
  [21.838, 73.7191, 'Ekta Nagar', 'Kevadia', 'Statue of Unity viewpoint, go early to skip the crowd.'],
  [20.577, 73.747, 'Saputara', 'Saputara', 'Chomasa ma Saputara ekdum lilu lilu hoy.'],
  [20.596, 72.9, 'Valsad', 'Tithal', 'Black sand beach, go at sunset.'],
  [23.8589, 72.1016, 'Patan', 'Rani ki Vav', 'Vav savare thandi hoy, vahela jajo.'],
  [23.5835, 72.133, 'Mehsana', 'Modhera', 'Sun Temple par January ma dance festival hoy che.'],
  [22.485, 73.535, 'Pavagadh', 'Champaner', null],
  [22.546, 72.93, 'Anand', 'Vallabh Vidyanagar', null],
  [21.329, 72.625, 'Navsari', 'Dandi', 'Dandi beach, itihas ane dariyo bey ek sathe.'],
  [21.7, 72.98, 'Bharuch', 'Golden Bridge', null],
  [22.815, 70.837, 'Morbi', 'Mani Mandir', null],
];

const SEED_NAMES = [
  'hetal.patel',
  'dhruv_vaghela',
  'kinjal.ahd',
  'parth_desai',
  'nirali.shah',
  'jigar_surti',
  'foram.mehta',
  'harsh.joshi',
  'krupa_trivedi',
  'chirag.parmar',
  'mitali_bhatt',
  'ketan.solanki',
  'rutvi.pandya',
  'yash_chauhan',
  'drashti.modi',
  'bhavin.rathod',
  'khushi_dave',
  'nikunj.gohil',
  'pooja.amin',
  'darshan_raval',
  'ishita.thakkar',
  'maulik_jadeja',
  'riddhi.vyas',
  'sagar.prajapati',
  'heer_kotak',
  'tejas.barot',
  'vidhi_soni',
  'jay.makwana',
  'hiral.panchal',
  'kaushal_zala',
  'prachi.majmudar',
  'smit_bhavsar',
  'dhara.kansara',
  'rohan.limbachiya',
  'nidhi_jani',
  'aakash.dabhi',
  'janvi_rana',
  'meet.sutariya',
  'palak.dholakia',
  'keyur_sheth',
  'avni.chudasama',
  'viral_ghelani',
  'payal.mistry',
  'harshil_tank',
  'krishna.vora',
  'umang_lakhani',
  'bansi.kanani',
  'hardik_savaliya',
  'tulsi.purohit',
  'het_kachhadiya',
];

// 30 Gujlish, 10 Hinglish, 10 English; the last of each list are replies.
const GUJLISH = [
  'Kem cho badha! Aaje savare paani pivdavi didhu 🌱',
  'Mast jagya che, saanje bahu saras pavan aave che',
  'Aa zaad motu thase tyare chhaya ma besishu 😄',
  'Bhai, roj paani aapjo, garmi bahu che',
  'Majja aavi gai! Kal pachho aavish',
  'Amdavad vala kya cho? Aapde pan ek ropi daiye',
  'Saras kaam! Aavu j chalu rakhjo',
  'Mari dikri ne aa batavyu, ene bahu gamyu',
  'Savare chalva aavu tyare jou chu, roj thodu motu lage che 😊',
  'Aa area ma vadhare zaad ni jarur che',
  'Jordar! Aapdu Gujarat lilu banavvanu che 💚',
  'Kal raate varsad padyo hato ke? Maati bhini hati',
  'Chaa pi ne pachhi paani aapyu ☕',
  'Tame lok ketla vagye aavo cho? Hu 7 vagye aavu chu',
  'Ekdum mast idea che aa app ni',
  'Aa jagya e saras chhaya thase pachhi',
  'Bija mitro ne pan link mokli didhi 👍',
  'Aaje na 3 paani puri kari didha ✅',
  'Saanje family sathe aavya hata, badha ne gamyu',
  'Aavta varshe aa jagya ekdum lili lagse',
  'Paani aapvanu bhulta nai, thandi ma pan jaruri che',
  'Lila zaad hoy to havaa pan saari rahe',
  'Maru ghar najik j che, hu dhyan rakhish',
  'Kya vaat che! Ketla badha paani 🙌',
  'Jamva gaya pachhi aavya ne paani aapyu 😂',
  'Saras photo pade evi jagya che',
  'Haji ek zaad ahiya joie, kal hu ropish',
  'Saachi vaat! 💯',
  'Haa, hu pan aavish',
  'Ekdum barobar 👌',
];
const HINGLISH = [
  'Bahut badhiya initiative hai yaar 👏',
  'Roz subah yahan walk karta hoon, ab paani bhi de dunga',
  'Is jagah pe shade ki bahut zarurat thi',
  'Kal phir aaunga, pakka 💪',
  'Mast hai bhai, aise hi chalte raho',
  'Office jaate time paani de diya aaj',
  'Itne log ek saath, dekh ke accha laga',
  'Bachon ko bhi le aaya tha, unko bahut maza aaya',
  'Garmi mein ye ped sabka sahara banega',
  'Sahi baat hai',
];
const ENGLISH = [
  'Lovely spot, the evening breeze here is great.',
  'Watered it on my morning run 🌱',
  'Great to see so many trees coming up in Gujarat.',
  'Brought my kids along today, they loved it.',
  'This place really needed some green.',
  "Can't wait to see this one fully grown.",
  'Tip: water early, the afternoon sun is harsh here.',
  'Already looking healthy!',
  'Shared this with my office group, more people coming.',
  'Agreed!',
];
const REPLIES = [GUJLISH.slice(-3), HINGLISH.slice(-1), ENGLISH.slice(-1)].flat();
const TOP_LEVEL = [GUJLISH.slice(0, -3), HINGLISH.slice(0, -1), ENGLISH.slice(0, -1)].flat();

const HOUR = 3_600_000;
const DAY_MS = 24 * HOUR;
let rng = 7;
const rand = () => {
  rng = (rng * 16807) % 2147483647;
  return rng / 2147483647;
};
const pick = <T>(xs: readonly T[]) => xs[Math.floor(rand() * xs.length)]!;

/** A time on the IST day `daysAgo` days back, between 6:00 and 21:00 IST, never in the future. */
function istTime(now: number, daysAgo: number) {
  const IST = 330 * 60_000;
  const midnight = Math.floor((now + IST) / DAY_MS) * DAY_MS - IST - daysAgo * DAY_MS;
  return Math.min(now - 5 * 60_000, midnight + 6 * HOUR + Math.floor(rand() * 15 * HOUR));
}

async function main() {
  if (SEED_NAMES.length !== 50 || SPOTS.length !== 40) throw new Error('Expected 50 names and 40 spots');
  const [existing] = await db.select({ n: count() }).from(users).where(eq(users.isSeed, true));
  if ((existing?.n ?? 0) > 0) {
    console.log('Seed accounts already exist, seed skipped. Purge them first to re-seed.');
    return;
  }
  const now = Date.now();
  const ids = new Map(SEED_NAMES.map((n) => [n, crypto.randomUUID()]));
  const points = new Map<string, number>();
  const add = (name: string, p: number) => points.set(name, (points.get(name) ?? 0) + p);
  const eventRows: (typeof events.$inferInsert)[] = [];

  // Trees: one per owner, planted 2, 1 or 0 days ago round-robin.
  const planted = SPOTS.map(([lat, lng, city, area, note], i) => {
    const id = crypto.randomUUID();
    const owner = SEED_NAMES[i]!;
    const at = istTime(now, 2 - (i % 3));
    const species: Species = pick(SPECIES);
    add(owner, POINTS.plant);
    return { id, owner, city, area, note, species, at, ...coarsen(lat, lng, id) };
  });

  // Joined shortly before their first plant; the 10 without a tree joined sometime in the 3 days.
  const joined = new Map(
    SEED_NAMES.map((n, i) => [n, (planted[i]?.at ?? istTime(now, Math.floor(rand() * 3))) - Math.floor(rand() * HOUR)]),
  );
  const treeEvent = (t: (typeof planted)[number]) => ({
    treeId: t.id,
    species: t.species,
    city: t.city,
    area: t.area,
  });

  // Waters: up to 3 other trees a day per account, each tree at most once a day per person.
  const waterRows: (typeof waters.$inferInsert)[] = [];
  const watered = new Map<string, { n: number; last: number }>();
  for (const name of SEED_NAMES) {
    for (let d = 2; d >= 0; d--) {
      const used = new Set<string>();
      for (let k = 0, want = 1 + Math.floor(rand() * 3); k < want; k++) {
        const tree = pick(planted);
        const at = istTime(now, d);
        if (tree.owner === name || used.has(tree.id) || tree.at > at || joined.get(name)! > at) continue;
        used.add(tree.id);
        const userId = ids.get(name)!;
        waterRows.push({ id: crypto.randomUUID(), treeId: tree.id, userId, day: dayKey(at), createdAt: at });
        const w = watered.get(tree.id) ?? { n: 0, last: 0 };
        watered.set(tree.id, { n: w.n + 1, last: Math.max(w.last, at) });
        add(name, POINTS.waterOther);
        add(tree.owner, POINTS.receiveWater);
        eventRows.push({
          id: crypto.randomUUID(),
          type: 'water',
          actor: name,
          userId,
          ...treeEvent(tree),
          createdAt: at,
        });
      }
    }
  }

  // Comments: top-level on random trees after planting, then replies under someone else's comment.
  type Row = typeof comments.$inferInsert & { author: string; createdAt: number };
  const commentRows: Row[] = [];
  for (const body of TOP_LEVEL) {
    const tree = pick(planted);
    let author = pick(SEED_NAMES);
    while (author === tree.owner) author = pick(SEED_NAMES);
    const at = Math.min(now - 2 * 60_000, tree.at + 20 * 60_000 + Math.floor(rand() * (now - tree.at) * 0.8));
    commentRows.push({
      id: crypto.randomUUID(),
      treeId: tree.id,
      userId: ids.get(author)!,
      author,
      body,
      createdAt: at,
    });
  }
  const tops = [...commentRows];
  for (const body of REPLIES) {
    const parent = pick(tops);
    let author = pick(SEED_NAMES);
    while (author === parent.author) author = pick(SEED_NAMES);
    const at = Math.min(now - 60_000, parent.createdAt + 10 * 60_000 + Math.floor(rand() * 6 * HOUR));
    const userId = ids.get(author)!;
    commentRows.push({
      id: crypto.randomUUID(),
      treeId: parent.treeId,
      parentId: parent.id,
      userId,
      author,
      body,
      createdAt: at,
    });
  }
  for (const c of commentRows) {
    const t = planted.find((p) => p.id === c.treeId)!;
    eventRows.push({
      id: crypto.randomUUID(),
      type: 'comment',
      actor: c.author,
      userId: c.userId,
      ...treeEvent(t),
      createdAt: c.createdAt,
    });
  }
  for (const name of SEED_NAMES) {
    eventRows.push({
      id: crypto.randomUUID(),
      type: 'join',
      actor: name,
      userId: ids.get(name)!,
      createdAt: joined.get(name)!,
    });
  }
  for (const t of planted) {
    eventRows.push({
      id: crypto.randomUUID(),
      type: 'plant',
      actor: t.owner,
      userId: ids.get(t.owner)!,
      ...treeEvent(t),
      createdAt: t.at,
    });
  }

  await db.batch([
    db.insert(users).values(
      SEED_NAMES.map((name) => ({
        id: ids.get(name)!,
        username: name,
        usernameKey: name.toLowerCase(),
        avatar: pick(AVATARS),
        points: points.get(name) ?? 0,
        isSeed: true,
        createdAt: joined.get(name)!,
        updatedAt: now,
      })),
    ),
    db.insert(trees).values(
      planted.map((t) => ({
        id: t.id,
        userId: ids.get(t.owner)!,
        species: t.species,
        lat: t.lat,
        lng: t.lng,
        city: t.city,
        area: t.area,
        note: t.note,
        waterCount: watered.get(t.id)?.n ?? 0,
        lastWateredAt: watered.get(t.id)?.last ?? null,
        plantedAt: t.at,
        day: dayKey(t.at),
        isSeed: true,
      })),
    ),
    db.insert(waters).values(waterRows),
    db.insert(comments).values(commentRows.map(({ author: _, ...c }) => c)),
    db.insert(events).values(eventRows),
  ]);

  console.log(
    `Seeded ${SEED_NAMES.length} accounts, ${planted.length} trees, ${waterRows.length} waters, ${commentRows.length} comments, ${eventRows.length} events.`,
  );
}

main().then(
  () => process.exit(0),
  (err) => {
    console.error(err);
    process.exit(1);
  },
);
