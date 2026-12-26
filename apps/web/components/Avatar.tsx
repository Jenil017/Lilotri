import type { Avatar as AvatarId } from '@lilotri/shared';

// Preset avatars with Gujarati motifs. Stroke icons on a tinted tile; no uploads by design.
const GLYPH: Record<AvatarId, { bg: string; fg: string; d: string }> = {
  kite: { bg: '#fcebc4', fg: '#9a6408', d: 'M12 3l7 7-7 7-7-7zM12 17c0 2 1 3 3 4' },
  diya: { bg: '#ffe1cc', fg: '#a4471a', d: 'M4 14h16c0 3-4 5-8 5s-8-2-8-5zM12 4c2 2 2 5 0 7-2-2-2-5 0-7z' },
  chai: { bg: '#f1e4d6', fg: '#7a4b23', d: 'M5 9h11v5a5 5 0 0 1-10 0zM16 10h2a2 2 0 0 1 0 4h-2M8 3v3M11 3v3' },
  peacock: {
    bg: '#dcecf5',
    fg: '#1d5f86',
    d: 'M12 21V11M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 7h.01M6 13c2-1 4 0 6 2M18 13c-2-1-4 0-6 2',
  },
  lion: {
    bg: '#f8e7c5',
    fg: '#8a5a06',
    d: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM9 11h.01M15 11h.01M10 15c1 1 3 1 4 0',
  },
  lotus: {
    bg: '#fbe2ec',
    fg: '#9b2c5a',
    d: 'M12 19c-4 0-7-3-8-7 3 0 6 2 8 5 2-3 5-5 8-5-1 4-4 7-8 7zM12 17c-2-3-2-8 0-12 2 4 2 9 0 12z',
  },
  mango: { bg: '#fff0c9', fg: '#8a5a06', d: 'M14 4c4 2 5 8 2 12s-9 5-10 1 1-7 4-9 2-4 4-4zM14 4c0-1 1-2 2-2' },
  drum: { bg: '#e7e3f5', fg: '#4b3c8c', d: 'M5 8c0-2 3-3 7-3s7 1 7 3v8c0 2-3 3-7 3s-7-1-7-3zM5 8c0 2 3 3 7 3s7-1 7-3' },
  rangoli: {
    bg: '#e3efe4',
    fg: '#1e6b3f',
    d: 'M12 3v18M3 12h18M6 6l12 12M18 6 6 18M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z',
  },
  sun: {
    bg: '#fff1d2',
    fg: '#9a6408',
    d: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5 19 19M5 19l1.5-1.5M17.5 6.5 19 5',
  },
};

/** Decorative: whatever shows the avatar also shows (or labels) the name. */
export function Avatar({ id, size = 32 }: { id: AvatarId; size?: number }) {
  const g = GLYPH[id] ?? GLYPH.kite;
  return (
    <span
      className="grid shrink-0 place-items-center rounded-[30%]"
      style={{ width: size, height: size, background: g.bg }}
      aria-hidden="true"
    >
      <svg
        width={size * 0.6}
        height={size * 0.6}
        viewBox="0 0 24 24"
        fill="none"
        stroke={g.fg}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d={g.d} />
      </svg>
    </span>
  );
}
