import { GUJARAT_BOUNDS } from '@lilotri/shared';
import { AppError } from './context';

const PHOTON = 'https://photon.komoot.io';
const HEADERS = { 'User-Agent': 'Lilotri/0.1 (community map)' };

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
  const res = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(5000) });
  if (!res.ok) throw new AppError(503, 'GEO_UNAVAILABLE', 'Map lookup is busy. Try again in a moment.');
  return res.json();
}

/** Where a point is (nearest feature within 5 km, so fields and villages resolve too). The state decides whether planting is allowed (exact, unlike a box check). */
export async function reverseGeocode(lat: number, lng: number) {
  const { features } = await photon('/reverse', { lat: String(lat), lon: String(lng), limit: '1', radius: '5' });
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
