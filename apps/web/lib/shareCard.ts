import { SPECIES_NAME, type Species } from '@lilotri/shared';
import { withArticle } from './format';
import { spriteUrl } from './sprites';

const W = 1080;
const H = 1350;

function font(varName: string, fallback: string) {
  const family = getComputedStyle(document.documentElement).getPropertyValue(varName).trim();
  return family || fallback;
}

async function loadImage(src: string) {
  const img = new Image();
  img.src = src;
  await img.decode();
  return img;
}

/** Portrait share card drawn on a canvas in the browser (no server cost). */
async function drawCard(species: Species, stage: number, place: string, mine: boolean): Promise<Blob> {
  await document.fonts.ready;
  const brand = font('--font-baloo', 'sans-serif');
  const sans = font('--font-inter', 'sans-serif');
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#1e6b3f';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#14492b';
  ctx.beginPath();
  ctx.ellipse(W / 2, H * 0.47, 380, 380, 0, 0, Math.PI * 2);
  ctx.fill();

  const tree = await loadImage(spriteUrl(species, Math.max(stage, 3)));
  ctx.drawImage(tree, W / 2 - 256, H * 0.47 - 330, 512, 576);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 84px ${brand}`;
  ctx.fillText(
    mine ? `I planted ${withArticle(SPECIES_NAME[species])}` : `${withArticle(SPECIES_NAME[species])} is growing`,
    W / 2,
    150,
  );
  ctx.font = `500 44px ${sans}`;
  ctx.fillStyle = '#e3efe4';
  ctx.fillText(`in ${place}`, W / 2, 222);

  ctx.font = `800 64px ${brand}`;
  ctx.fillStyle = '#ffffff';
  ctx.fillText('Lilotri · લીલોતરી', W / 2, H - 170);
  ctx.font = `600 38px ${sans}`;
  ctx.fillStyle = '#e9a21b';
  ctx.fillText('Plant one tree a day on the map of Gujarat', W / 2, H - 104);

  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('canvas'))), 'image/png'),
  );
}

/** Share with the system sheet (image + link), or fall back to copying the link. */
export async function shareTree(opts: {
  species: Species;
  stage: number;
  place: string;
  treeId: string;
  mine: boolean;
}) {
  const url = `${location.origin}/?tree=${encodeURIComponent(opts.treeId)}`;
  const text = `${opts.mine ? 'I planted' : 'Look at'} ${withArticle(SPECIES_NAME[opts.species])} in ${opts.place} on Lilotri`;
  try {
    const blob = await drawCard(opts.species, opts.stage, opts.place, opts.mine);
    const file = new File([blob], 'lilotri.png', { type: 'image/png' });
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], text, url });
      return 'shared' as const;
    }
    if (navigator.share) {
      await navigator.share({ text, url });
      return 'shared' as const;
    }
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') return 'cancelled' as const;
  }
  await navigator.clipboard?.writeText(`${text} ${url}`);
  return 'copied' as const;
}
