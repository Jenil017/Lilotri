import { AppError } from './context';

// Romanised English / Hindi / Gujarati abuse. Matched after normalising leetspeak and repeated letters.
// Short roots are matched as whole words only; longer ones also inside other words.
const WORDS = [
  'fuck',
  'fuk',
  'shit',
  'bitch',
  'bastard',
  'asshole',
  'dick',
  'cunt',
  'slut',
  'whore',
  'rape',
  'nigger',
  'faggot',
  'chutiya',
  'chutiye',
  'chut',
  'madarchod',
  'mc',
  'bc',
  'bhenchod',
  'behenchod',
  'bhosdi',
  'bhosdike',
  'bhosda',
  'gaand',
  'gand',
  'gandu',
  'lund',
  'loda',
  'lauda',
  'lavda',
  'randi',
  'harami',
  'kamina',
  'jhatu',
  'chodu',
  'chod',
  'gaandu',
  'raand',
  'chinal',
  'bhadvo',
  'bhadva',
  'bhadwa',
  'lodu',
  'lodo',
  'gando',
  'bhosdina',
  'bhosadina',
  'tari ma',
  'tari maa',
  'chodya',
];
const LONG = WORDS.filter((w) => w.length >= 5);
const SHORT = new Set(WORDS.filter((w) => w.length < 5));

const LEET: Record<string, string> = {
  '0': 'o',
  '1': 'i',
  '3': 'e',
  '4': 'a',
  '5': 's',
  '7': 't',
  '@': 'a',
  $: 's',
  '!': 'i',
};

function normalise(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[013457@$!]/g, (ch) => LEET[ch] ?? ch)
    .replace(/[^a-z\s]/g, ' ')
    .replace(/(.)\1{2,}/g, '$1') // "fuuuuck" -> "fuck"
    .replace(/\s+/g, ' ')
    .trim();
}

export function isAbusive(input: string): boolean {
  const text = normalise(input);
  if (!text) return false;
  const words = text.split(' ');
  if (words.some((w) => SHORT.has(w))) return true;
  const squashed = text.replace(/ /g, '');
  return LONG.some((w) => squashed.includes(w.replace(/ /g, '')));
}

export function assertClean(input: string | undefined, field: string) {
  if (input && isAbusive(input)) {
    throw new AppError(400, 'ABUSIVE', `Please keep the ${field} friendly. That wording isn't allowed.`);
  }
}
