import { SPECIES, type Species, STAGES } from '@lilotri/shared';

// ponytail: procedural placeholder art; swap for the Blender WebP renders (docs/plan.md §10) by
// replacing spriteUrl() with a static path, the map and panels read only this function.

type Look = { canopy: string; shade: string; shape: 'round' | 'wide' | 'tall' | 'umbrella'; bloom?: string };
const LOOK: Record<Species, Look> = {
  neem: { canopy: '#4e9b4c', shade: '#3b7d3a', shape: 'round' },
  mango: { canopy: '#2f6e3b', shade: '#22552c', shape: 'round' },
  banyan: { canopy: '#5b8e3e', shade: '#46722e', shape: 'wide' },
  gulmohar: { canopy: '#e0582e', shade: '#c0431e', shape: 'umbrella', bloom: '#f7b267' },
  ashoka: { canopy: '#2e7d4f', shade: '#21603b', shape: 'tall' },
};
const WILT = { canopy: '#a39a52', shade: '#857c3c' };
const TRUNK = '#7a5230';

function canopy(look: Look, wilted: boolean, s: number): string {
  const c = wilted ? WILT.canopy : look.canopy;
  const d = wilted ? WILT.shade : look.shade;
  const hi = `<circle cx="${32 - 6 * s}" cy="${44 - 30 * s}" r="${5 * s}" fill="#fff" opacity=".22"/>`;
  switch (look.shape) {
    case 'wide':
      return `<ellipse cx="32" cy="${60 - 30 * s}" rx="${28 * s}" ry="${15 * s}" fill="${d}"/><ellipse cx="32" cy="${57 - 32 * s}" rx="${25 * s}" ry="${13 * s}" fill="${c}"/>${hi}`;
    case 'tall':
      return `<ellipse cx="32" cy="${60 - 34 * s}" rx="${11 * s}" ry="${26 * s}" fill="${d}"/><ellipse cx="31" cy="${58 - 35 * s}" rx="${9 * s}" ry="${23 * s}" fill="${c}"/>${hi}`;
    case 'umbrella': {
      const dots =
        look.bloom && !wilted && s > 0.7
          ? [-12, -4, 5, 13, -8, 9]
              .map(
                (dx, i) =>
                  `<circle cx="${32 + dx * s}" cy="${56 - 32 * s + (i % 2 ? 5 : -3) * s}" r="${2.2 * s}" fill="${look.bloom}"/>`,
              )
              .join('')
          : '';
      return `<ellipse cx="32" cy="${60 - 28 * s}" rx="${27 * s}" ry="${12 * s}" fill="${d}"/><ellipse cx="32" cy="${57 - 30 * s}" rx="${24 * s}" ry="${12 * s}" fill="${c}"/>${dots}${hi}`;
    }
    default:
      return `<circle cx="${22 + 10 * (1 - s)}" cy="${60 - 26 * s}" r="${12 * s}" fill="${d}"/><circle cx="${42 - 10 * (1 - s)}" cy="${60 - 26 * s}" r="${12 * s}" fill="${d}"/><circle cx="32" cy="${58 - 34 * s}" r="${16 * s}" fill="${c}"/>${hi}`;
  }
}

/** SVG markup for one species at one growth stage (0 seed … 3 full), optionally wilted. */
export function treeSvg(sp: Species, stage: number, wilted = false): string {
  const look = LOOK[sp];
  const shadow = '<ellipse cx="32" cy="68" rx="18" ry="4" fill="#24301f" opacity=".2"/>';
  let body: string;
  if (stage <= 0) {
    const leaf = wilted ? WILT.canopy : '#4e9b4c';
    body = `<ellipse cx="32" cy="66" rx="14" ry="5" fill="#8b6a45"/><path d="M32 64V52" stroke="${leaf}" stroke-width="3" stroke-linecap="round"/><path d="M32 56c-7 0-11-4-11-10 7 0 11 4 11 10z" fill="${leaf}"/><path d="M32 53c0-7 4-11 11-11 0 7-4 11-11 11z" fill="${leaf}"/>`;
  } else {
    const s = [0, 0.55, 0.78, 1][stage] ?? 1;
    const trunkTop = 66 - 30 * s;
    const roots =
      look.shape === 'wide' && s > 0.7
        ? `<path d="M20 66v-16M44 66v-16" stroke="${TRUNK}" stroke-width="2" opacity=".8"/>`
        : '';
    body = `<rect x="${32 - 2.5 * s - 1}" y="${trunkTop}" width="${5 * s + 2}" height="${68 - trunkTop}" rx="2" fill="${TRUNK}"/>${roots}${canopy(look, wilted, s)}`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="72" viewBox="0 0 64 72">${shadow}${body}</svg>`;
}

const cache = new Map<string, string>();
export function spriteUrl(sp: Species, stage: number, wilted = false): string {
  const key = `${sp}-${stage}-${wilted ? 1 : 0}`;
  let url = cache.get(key);
  if (!url) {
    url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(treeSvg(sp, stage, wilted))}`;
    cache.set(key, url);
  }
  return url;
}

export const spriteId = (sp: Species, stage: number, wilted: boolean) => `t-${sp}-${stage}${wilted ? '-w' : ''}`;

/** Every sprite the map needs, for registering with map.addImage. */
export const ALL_SPRITES = SPECIES.flatMap((sp) =>
  STAGES.flatMap((_, stage) =>
    [false, true].map((wilted) => ({ id: spriteId(sp, stage, wilted), url: spriteUrl(sp, stage, wilted) })),
  ),
);
