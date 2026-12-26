import { photonSearchUrl, toPlaceResults } from '@lilotri/shared';
import { AppError } from './context';

const PHOTON = 'https://photon.komoot.io';
const NOMINATIM = 'https://nominatim.openstreetmap.org';
// Both public OSM services ask apps to identify themselves.
const HEADERS = { 'User-Agent': 'Lilotri/0.1 (+https://lilotri.vercel.app)' };

type PhotonProps = {
  osm_key?: string;
  name?: string;
  street?: string;
  locality?: string;
  district?: string;
  city?: string;
  county?: string;
  state?: string;
  postcode?: string;
};
type PhotonResponse = { features: { geometry: { coordinates: [number, number] }; properties: PhotonProps }[] };

async function photon(path: string, params: Record<string, string>): Promise<PhotonResponse> {
  const url = `${PHOTON}${path}?${new URLSearchParams({ lang: 'en', ...params })}`;
  const res = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(5000) }).catch(() => null);
  if (!res?.ok) {
    console.error('photon failed', path, res?.status ?? 'network');
    throw busy();
  }
  return res.json();
}

const busy = () => new AppError(503, 'GEO_UNAVAILABLE', 'Map lookup is busy. Try again in a moment.');

type NominatimAddress = {
  state?: string;
  city?: string;
  town?: string;
  village?: string;
  county?: string;
  state_district?: string;
  suburb?: string;
  neighbourhood?: string;
  quarter?: string;
  city_district?: string;
  postcode?: string;
};

/** Fallback when Photon refuses (its public server throttles shared cloud IPs such as Workers'). */
async function nominatimReverse(lat: number, lng: number) {
  const params = new URLSearchParams({ format: 'jsonv2', lat: String(lat), lon: String(lng), zoom: '14' });
  const res = await fetch(`${NOMINATIM}/reverse?${params}`, {
    headers: { ...HEADERS, 'Accept-Language': 'en' },
    signal: AbortSignal.timeout(5000),
  }).catch(() => null);
  if (!res?.ok) {
    console.error('nominatim failed', res?.status ?? 'network');
    throw busy();
  }
  const { address: a } = (await res.json()) as { address?: NominatimAddress };
  if (!a) return null;
  return {
    state: a.state ?? '',
    city: a.city ?? a.town ?? a.state_district,
    place: a.village ?? a.suburb ?? a.neighbourhood ?? a.quarter,
    area: a.city_district,
    postcode: a.postcode,
  };
}

/** place: a named place node (village, suburb); area: the source's weaker locality/district guess. */
type Place = { state: string; city?: string; place?: string; area?: string; postcode?: string };

/**
 * India Post directory: a PIN's post office is a real area name ("Mota Varachha") and its district a clean
 * city ("Surat"). OSM lacks many Indian suburbs, so this fills the gap.
 */
async function pinPlace(pin: string | undefined) {
  if (!pin || !/^\d{6}$/.test(pin)) return null;
  // ponytail: one uncached call per planting (max 1/user/day); cache in a table if volume grows.
  const res = await fetch(`https://api.postalpincode.in/pincode/${pin}`, {
    headers: HEADERS,
    signal: AbortSignal.timeout(4000),
  }).catch(() => null);
  if (!res?.ok) return null;
  const body = (await res.json().catch(() => null)) as
    | { PostOffice: { Name: string; BranchType: string; District: string }[] | null }[]
    | null;
  const all = body?.[0]?.PostOffice ?? [];
  if (!all.length) return null;
  // Branch offices are outlying villages; head/sub offices name the PIN's areas ("Ramnagar (Surat)" → "Ramnagar").
  const offices = all.filter((o) => o.BranchType !== 'Branch Post Office');
  const name = (o: { Name: string } | undefined) => o?.Name.replace(/\s*\(.*\)$/, '');
  return {
    district: all[0]!.District,
    // One office: the PIN *is* that area. Several: the head office is the best-known name, else only a guess.
    sure: name(offices.length === 1 ? offices[0] : offices.find((o) => o.BranchType === 'Head Post Office')),
    guess: name(offices[0] ?? all[0]),
  };
}

const titleCase = (v: string) => v.replace(/\b\w/g, (ch) => ch.toUpperCase());

async function finish(raw: Place) {
  const pin = await pinPlace(raw.postcode);
  const city = titleCase(pin?.district ?? raw.city ?? 'Gujarat');
  // Named place first (precise for villages), then the PIN's post office (OSM often lacks Indian suburbs).
  const area = raw.place ?? pin?.sure ?? raw.area ?? pin?.guess ?? city;
  return { state: raw.state, city, area };
}

/** Where a point is (nearest feature within 5 km, so fields and villages resolve too). The state decides whether planting is allowed (exact, unlike a box check). */
export async function reverseGeocode(lat: number, lng: number) {
  const res = await photon('/reverse', { lat: String(lat), lon: String(lng), limit: '1', radius: '5' }).catch(
    () => null,
  );
  // No Photon feature within 5 km (open countryside) is not "outside Gujarat": ask Nominatim too.
  const raw = fromPhoton(res?.features[0]?.properties) ?? (await nominatimReverse(lat, lng));
  return raw ? finish(raw) : null;
}

function fromPhoton(p: PhotonProps | undefined): Place | null {
  if (!p) return null;
  // A POI's own name (a mall, a shop) is never an area; only named places (suburb, village) are.
  const place = p.osm_key === 'place' ? p.name : undefined;
  // county is a taluka ("Adajan Taluka"): never a city.
  return { state: p.state ?? '', city: p.city, place, area: p.locality ?? p.district, postcode: p.postcode };
}

export async function searchPlaces(q: string) {
  const res = await fetch(photonSearchUrl(q), { headers: HEADERS, signal: AbortSignal.timeout(5000) }).catch(
    () => null,
  );
  if (!res?.ok) {
    console.error('photon failed /api', res?.status ?? 'network');
    throw busy();
  }
  return toPlaceResults(((await res.json()) as { features: Parameters<typeof toPlaceResults>[0] }).features, q);
}

// ~150 m cells at Gujarat's latitude (21-24°N).
const CELL_LAT = 0.00135;
const CELL_LNG = 0.00145;

/**
 * Privacy: a tree is stored only as a point inside the ~150 m cell around where it was planted, never
 * the exact spot. The nudge comes from the tree id, so it is fixed (can't be averaged away) and trees
 * in one cell don't stack.
 */
export function coarsen(lat: number, lng: number, id: string) {
  const a = Number.parseInt(id.slice(0, 4), 16) / 0xffff - 0.5;
  const b = Number.parseInt(id.slice(4, 8), 16) / 0xffff - 0.5;
  const round = (v: number) => Math.round(v * 1e5) / 1e5;
  return {
    lat: round((Math.floor(lat / CELL_LAT) + 0.5 + a * 0.7) * CELL_LAT),
    lng: round((Math.floor(lng / CELL_LNG) + 0.5 + b * 0.7) * CELL_LNG),
  };
}
