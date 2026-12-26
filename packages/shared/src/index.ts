import { z } from 'zod';

// ---------- species ----------
export const SPECIES = ['neem', 'mango', 'banyan', 'gulmohar', 'ashoka'] as const;
export type Species = (typeof SPECIES)[number];
export const SPECIES_NAME: Record<Species, string> = {
  neem: 'Neem',
  mango: 'Mango',
  banyan: 'Banyan',
  gulmohar: 'Gulmohar',
  ashoka: 'Ashoka',
};

// ---------- avatars (preset SVGs on the web side) ----------
export const AVATARS = ['kite', 'diya', 'chai', 'peacock', 'lion', 'lotus', 'mango', 'drum', 'rangoli', 'sun'] as const;
export type Avatar = (typeof AVATARS)[number];

// ---------- limits & points ----------
export const LIMITS = {
  plantsPerDay: 1,
  watersPerDay: 3,
  commentGapMs: 10_000,
  commentEditMs: 15 * 60_000,
  reportsToHide: 3,
  codeTtlMs: 10 * 60_000,
  codeResendMs: 60_000,
  codeSendsPerHour: 5,
  codeAttempts: 5,
  noteMax: 140,
  commentMax: 280,
} as const;

export const POINTS = { plant: 10, waterOther: 3, receiveWater: 2 } as const;

// ---------- growth (computed on read) ----------
export const STAGES = ['seed', 'sapling', 'young', 'full'] as const;
export type Stage = (typeof STAGES)[number];
const DAY_MS = 86_400_000;
const STAGE_AT = [0, 3, 8, 15] as const; // growth points needed per stage
const WILT_AFTER_DAYS = 5;

export function growthPoints(plantedAt: number, waterCount: number, now = Date.now()): number {
  return Math.floor((now - plantedAt) / DAY_MS) + waterCount;
}

export function stageIndex(plantedAt: number, waterCount: number, now = Date.now()): number {
  const gp = growthPoints(plantedAt, waterCount, now);
  let i = 0;
  for (let s = 0; s < STAGE_AT.length; s++) if (gp >= STAGE_AT[s]!) i = s;
  return i;
}

/** Growth points still needed for the next stage, or null when fully grown. */
export function pointsToNext(plantedAt: number, waterCount: number, now = Date.now()): number | null {
  const i = stageIndex(plantedAt, waterCount, now);
  const next = STAGE_AT[i + 1];
  return next === undefined ? null : next - growthPoints(plantedAt, waterCount, now);
}

export function isWilted(plantedAt: number, lastWateredAt: number | null, now = Date.now()): boolean {
  return now - (lastWateredAt ?? plantedAt) > WILT_AFTER_DAYS * DAY_MS;
}

// ---------- days are counted in India time ----------
const IST_OFFSET_MS = 330 * 60_000;
export function dayKey(ms = Date.now()): string {
  return new Date(ms + IST_OFFSET_MS).toISOString().slice(0, 10);
}

// ---------- goal milestones ----------
/** Last day (IST) of the current goal campaign. */
export const GOAL_DEADLINE = '2027-04-02';
/** Whole IST days from today until the deadline day; 0 on the day itself or after. */
export function goalDaysLeft(now = Date.now()): number {
  return Math.max(0, Math.round((Date.parse(GOAL_DEADLINE) - Date.parse(dayKey(now))) / DAY_MS));
}

const GOALS = [100, 250, 500, 1000, 2500, 5000, 10_000, 25_000, 50_000, 100_000];
export function nextGoal(total: number): number {
  return GOALS.find((g) => g > total) ?? Math.ceil((total + 1) / 100_000) * 100_000;
}

// ---------- geography ----------
/** Loose Gujarat box: a cheap pre-check. The exact check is the reverse geocode's state. */
export const GUJARAT_BOUNDS = { west: 68.1, south: 20.1, east: 74.5, north: 24.75 } as const;
export const inGujaratBox = (lng: number, lat: number) =>
  lng >= GUJARAT_BOUNDS.west &&
  lng <= GUJARAT_BOUNDS.east &&
  lat >= GUJARAT_BOUNDS.south &&
  lat <= GUJARAT_BOUNDS.north;

// ---------- request schemas (validated on both sides) ----------
const text = (max: number) => z.string().trim().max(max);

export const usernameSchema = z
  .string()
  .trim()
  .min(3, 'Username needs at least 3 characters')
  .max(20, 'Username can be at most 20 characters')
  .regex(/^[a-zA-Z0-9_. ]+$/, 'Use letters, numbers, spaces, dots or underscores');

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(254, 'That email is too long')
  .pipe(z.email('Enter a valid email address'));

export const emailStartSchema = z.object({ email: emailSchema });
export const emailVerifySchema = z.object({
  email: emailSchema,
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'Enter the 6-digit code from the email'),
});

export const createUserSchema = z.object({
  /** One-time ticket from /auth/email/verify proving the email belongs to this person. */
  ticket: z.string().min(20).max(128),
  username: usernameSchema,
  avatar: z.enum(AVATARS),
  gender: z.enum(['female', 'male', 'other']).optional(),
});
export type CreateUserInput = z.infer<typeof createUserSchema>;

export const updateMeSchema = z
  .object({ username: usernameSchema.optional(), avatar: z.enum(AVATARS).optional() })
  .refine((v) => v.username !== undefined || v.avatar !== undefined, 'Nothing to update');

export const createTreeSchema = z.object({
  species: z.enum(SPECIES),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  note: text(LIMITS.noteMax).optional(),
});
export type CreateTreeInput = z.infer<typeof createTreeSchema>;

const commentBody = text(LIMITS.commentMax).min(1, 'Write something first');
export const commentSchema = z.object({ body: commentBody, parentId: z.uuid().optional() });
export const commentEditSchema = z.object({ body: commentBody });

/** Fixed reaction set: one reaction per person per comment. */
export const REACTIONS = ['🌱', '❤️', '👏', '😂', '🙏'] as const;
export type Reaction = (typeof REACTIONS)[number];
export const reactionSchema = z.object({ emoji: z.enum(REACTIONS) });

export const bboxSchema = z.object({
  bbox: z
    .string()
    .regex(/^-?\d+(\.\d+)?(,-?\d+(\.\d+)?){3}$/, 'bbox must be west,south,east,north')
    .transform((s) => s.split(',').map(Number) as [number, number, number, number]),
});

export const searchSchema = z.object({ q: text(80).min(2) });

// ---------- place search (Photon) ----------
/** Photon search inside Gujarat. Called from the browser first: Photon refuses most Cloudflare Worker traffic. */
export function photonSearchUrl(q: string) {
  const b = GUJARAT_BOUNDS;
  const bbox = `${b.west},${b.south},${b.east},${b.north}`;
  return `https://photon.komoot.io/api?q=${encodeURIComponent(q)}&lang=en&limit=6&bbox=${bbox}`;
}
type PhotonFeature = {
  geometry: { coordinates: [number, number] };
  properties: { name?: string; street?: string; locality?: string; district?: string; city?: string; state?: string };
};
export type PlaceResult = { name: string; sub: string; lng: number; lat: number };
export function toPlaceResults(features: PhotonFeature[], q: string): PlaceResult[] {
  return features.map(({ geometry, properties: p }) => ({
    name: p.name ?? p.street ?? p.city ?? q,
    sub: [p.locality ?? p.district, p.city, p.state].filter(Boolean).join(', '),
    lng: geometry.coordinates[0],
    lat: geometry.coordinates[1],
  }));
}

// ---------- shared response shapes ----------
export type ApiError = { code: string; message: string };
export type ApiResult<T> = { ok: true; data: T } | { ok: false; error: ApiError };

export type TreePoint = { id: string; sp: Species; lat: number; lng: number; stage: number; wilted: boolean };
