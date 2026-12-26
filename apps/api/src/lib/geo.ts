import { GUJARAT_BOUNDS } from '@lilotri/shared';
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
  const city = a.city ?? a.town ?? a.state_district ?? a.county ?? 'Gujarat';
  const area = a.suburb ?? a.neighbourhood ?? a.quarter ?? a.city_district ?? a.village ?? city;
  return { state: a.state ?? '', city, area };
}

/** Where a point is (nearest feature within 5 km, so fields and villages resolve too). The state decides whether planting is allowed (exact, unlike a box check). */
export async function reverseGeocode(lat: number, lng: number) {
  const res = await photon('/reverse', { lat: String(lat), lon: String(lng), limit: '1', radius: '5' }).catch(
    () => null,
  );
  if (!res) return nominatimReverse(lat, lng);
  const { features } = res;
  const p = features[0]?.properties;
  if (!p) return null;
  const city = p.city ?? p.county ?? p.district ?? 'Gujarat';
  // A POI's own name (a mall, a shop) is never an area; only named places (suburb, village) are.
  const place = p.osm_key === 'place' ? p.name : undefined;
  const area = p.locality ?? p.district ?? place ?? p.street ?? city;
  return { state: p.state ?? '', city, area: area === city ? city : area };
}

const BBOX = `${GUJARAT_BOUNDS.west},${GUJARAT_BOUNDS.south},${GUJARAT_BOUNDS.east},${GUJARAT_BOUNDS.north}`;

export async function searchPlaces(q: string) {
  const { features } = await photon('/api', { q, bbox: BBOX, limit: '6' });
  return features.map(({ geometry, properties: p }) => ({
    name: p.name ?? p.street ?? p.city ?? q,
    sub: [p.locality ?? p.district, p.city, p.state].filter(Boolean).join(', '),
    lng: geometry.coordinates[0],
    lat: geometry.coordinates[1],
  }));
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
