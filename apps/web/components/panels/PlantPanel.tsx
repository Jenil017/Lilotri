'use client';

import { LIMITS, SPECIES, SPECIES_NAME, type Species } from '@lilotri/shared';
import { Crosshair, LocateFixed, Share2 } from 'lucide-react';
import { motion } from 'motion/react';
import { useId } from 'react';
import { spriteUrl } from '@/lib/sprites';
import { Button, Notice } from '../ui';

export type Draft = { species: Species; note: string };
export type LocateState = 'locating' | 'found' | 'manual';

const BLURB: Record<Species, string> = {
  neem: 'Hardy, shady, loves heat',
  mango: 'Summer fruit for the street',
  banyan: 'Gujarat’s giant, lives for centuries',
  gulmohar: 'Orange-red blooms in May',
  ashoka: 'Tall, neat, evergreen',
};

type Props = {
  draft: Draft;
  onDraft: (d: Draft) => void;
  locate: LocateState;
  onLocate: () => void;
  onSubmit: () => void;
  pending: boolean;
  error: string | null;
  plantsLeft: number | undefined;
};

export function PlantPanel({ draft, onDraft, locate, onLocate, onSubmit, pending, error, plantsLeft }: Props) {
  const noteId = useId();
  const errorId = useId();

  if (plantsLeft === 0) {
    return (
      <Notice title="You've planted today's tree">
        <p className="text-sm text-muted">
          Come back tomorrow for the next one. Meanwhile, water 3 trees near you to help them grow.
        </p>
      </Notice>
    );
  }

  return (
    <form
      className="flex flex-col gap-4"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
    >
      <div className="flex items-start gap-2.5 rounded-2xl bg-ground p-3 text-sm" aria-live="polite">
        {locate === 'locating' ? (
          <LocateFixed className="mt-0.5 size-4 shrink-0 text-water motion-safe:animate-pulse" aria-hidden="true" />
        ) : (
          <Crosshair className="mt-0.5 size-4 shrink-0 text-leaf" aria-hidden="true" />
        )}
        <p className="min-w-0 flex-1">
          {locate === 'locating' && 'Finding where you are…'}
          {locate === 'found' && 'Pin is on your location. Drag the map to fine-tune it.'}
          {locate === 'manual' && 'Drag the map to put the pin on your spot.'}
          <span className="block text-xs text-muted">
            Pick a public place, like a park, divider or school ground. For privacy, the map shows your tree within
            about 150 m, never the exact spot. Planted trees can't be moved.
          </span>
        </p>
        {locate === 'manual' && (
          <button
            type="button"
            onClick={onLocate}
            className="min-h-9 shrink-0 rounded-lg px-2 text-xs font-bold text-water hover:bg-water-soft"
          >
            Use my location
          </button>
        )}
      </div>

      <fieldset className="min-w-0">
        <legend className="mb-2 text-xs font-semibold text-muted">Tree</legend>
        <div className="-mx-1 flex snap-x gap-2 overflow-x-auto px-1 pb-1">
          {SPECIES.map((sp) => {
            const on = draft.species === sp;
            return (
              <label key={sp} className="shrink-0 snap-start cursor-pointer">
                <input
                  type="radio"
                  name="species"
                  value={sp}
                  checked={on}
                  onChange={() => onDraft({ ...draft, species: sp })}
                  className="peer sr-only"
                />
                <span className="flex w-[104px] flex-col items-center gap-1 rounded-2xl border-2 border-line bg-surface p-2 text-center transition-colors duration-150 peer-checked:border-leaf peer-checked:bg-leaf-soft peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-marigold">
                  <motion.img
                    src={spriteUrl(sp, 3)}
                    alt=""
                    width={48}
                    height={54}
                    animate={{ scale: on ? 1.08 : 1, y: on ? -2 : 0 }}
                    transition={{ duration: 0.2, ease: [0.25, 1, 0.5, 1] }}
                  />
                  <span className="text-sm font-bold">{SPECIES_NAME[sp]}</span>
                  <span className="text-[12px] leading-tight text-muted">{BLURB[sp]}</span>
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <div className="flex flex-col gap-1">
        <label htmlFor={noteId} className="flex justify-between text-xs font-semibold text-muted">
          <span>Local tip (optional)</span>
          <span className="tabular-nums">
            {draft.note.length}/{LIMITS.noteMax}
          </span>
        </label>
        <textarea
          id={noteId}
          value={draft.note}
          onChange={(e) => onDraft({ ...draft, note: e.target.value })}
          maxLength={LIMITS.noteMax}
          rows={2}
          placeholder="Best chai in the lane is right here"
          aria-invalid={!!error}
          aria-describedby={error ? errorId : undefined}
          className="resize-none rounded-xl border border-field bg-surface px-3 py-2 text-base placeholder:text-muted"
        />
      </div>

      {error && (
        <p id={errorId} role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}

      {/* Sticky: on short phones the sheet scrolls, and the main action must stay in thumb reach. */}
      <div className="sticky bottom-0 -mx-4 bg-surface px-4 pt-2 pb-1 lg:-mx-5 lg:px-5">
        <Button type="submit" className="w-full" loading={pending} disabled={locate === 'locating'}>
          Plant {SPECIES_NAME[draft.species].toLowerCase()} here
        </Button>
      </div>
    </form>
  );
}

export function PlantedPanel({
  species,
  place,
  onShare,
  onView,
}: {
  species: Species;
  place: string;
  onShare: () => void;
  onView: () => void;
}) {
  return (
    <div className="flex flex-col items-center gap-3 text-center">
      <motion.img
        src={spriteUrl(species, 0)}
        alt=""
        width={96}
        height={108}
        style={{ transformOrigin: '50% 100%' }}
        initial={{ scaleY: 0.2, opacity: 0 }}
        animate={{ scaleY: 1, opacity: 1 }}
        transition={{ duration: 0.5, ease: [0.25, 1, 0.5, 1] }}
      />
      <p className="font-brand text-2xl font-bold">Your {SPECIES_NAME[species].toLowerCase()} is in the ground</p>
      <p className="max-w-[36ch] text-sm text-muted">
        In {place}. It grows every day on its own, and faster when people water it. Come back tomorrow for your next
        tree.
      </p>
      <div className="flex w-full gap-2">
        <Button variant="secondary" className="flex-1" onClick={onView}>
          See my tree
        </Button>
        <Button className="flex-1" onClick={onShare}>
          <Share2 className="size-4" aria-hidden="true" />
          Share
        </Button>
      </div>
    </div>
  );
}
