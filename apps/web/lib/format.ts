import { SPECIES_NAME, type Species } from '@lilotri/shared';

export function timeAgo(ms: number, now = Date.now()): string {
  const s = Math.max(0, Math.round((now - ms) / 1000));
  if (s < 60) return 'just now';
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  return d === 1 ? 'yesterday' : `${d} days ago`;
}

const withArticle = (word: string) => `${/^[aeiou]/i.test(word) ? 'an' : 'a'} ${word}`;
const place = (area: string | null, city: string | null) =>
  area && city && area !== city ? `${area}, ${city}` : (area ?? city ?? 'Gujarat');

export type FeedEvent = {
  type: 'plant' | 'water' | 'comment' | 'join' | 'bot';
  actor: string;
  species: Species | null;
  city: string | null;
  area: string | null;
  text: string | null;
};

/** Activity line without the actor (rendered bold separately). */
export function eventText(e: FeedEvent): string {
  const tree = e.species ? withArticle(SPECIES_NAME[e.species]) : 'a tree';
  switch (e.type) {
    case 'plant':
      return `planted ${tree} in ${place(e.area, e.city)}`;
    case 'water':
      return `watered ${tree} in ${place(e.area, e.city)}`;
    case 'comment':
      return `commented on ${tree} in ${place(e.area, e.city)}`;
    case 'join':
      return 'joined Lilotri';
    case 'bot':
      return e.text ?? '';
  }
}

export const formatNumber = (n: number) => n.toLocaleString('en-IN');
export { place, withArticle };
