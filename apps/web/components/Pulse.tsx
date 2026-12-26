'use client';

import { goalDaysLeft } from '@lilotri/shared';
import { AnimatePresence, animate, motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { eventText, formatNumber, timeAgo } from '@/lib/format';
import { useReducedMotion } from '@/lib/media';
import { useActivity, useStats } from '@/lib/queries';
import { LoadError } from './ui';

/** Number that counts up to its new value (instant with reduced motion). */
function CountUp({ value }: { value: number }) {
  const [shown, setShown] = useState(value);
  const from = useRef(0);
  const reduced = useReducedMotion();
  useEffect(() => {
    if (reduced) {
      setShown(value);
      from.current = value;
      return;
    }
    const controls = animate(from.current, value, {
      duration: 0.9,
      ease: [0.25, 1, 0.5, 1],
      onUpdate: (v) => setShown(Math.round(v)),
    });
    from.current = value;
    return () => controls.stop();
  }, [value, reduced]);
  return <span className="tabular-nums">{formatNumber(shown)}</span>;
}

/** Desktop stats card: the goal is the headline, the rest is one quiet line. */
export function StatsCard() {
  const { data, error, refetch } = useStats();
  if (!data && error) return <LoadError what="the tree count" onRetry={() => refetch()} />;
  if (!data) {
    return (
      <div className="flex flex-col gap-3" role="status">
        <span className="sr-only">Loading stats</span>
        <span className="h-4 w-40 animate-pulse rounded bg-line/70" />
        <span className="h-10 w-32 animate-pulse rounded bg-line/70" />
        <span className="h-2 animate-pulse rounded bg-line/70" />
      </div>
    );
  }
  const progress = Math.min(100, (data.trees / data.nextGoal) * 100);
  const daysLeft = goalDaysLeft();
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted">Trees planted across Gujarat</p>
      <p className="font-brand text-[44px] leading-none font-extrabold text-leaf-dark">
        <CountUp value={data.trees} />
      </p>
      <div className="flex flex-col gap-1.5">
        <span className="h-2 overflow-hidden rounded-full bg-marigold-soft" aria-hidden="true">
          <motion.span
            className="block h-full rounded-full bg-marigold"
            initial={{ width: 0 }}
            animate={{ width: `${progress}%` }}
            transition={{ duration: 0.9, ease: [0.25, 1, 0.5, 1] }}
          />
        </span>
        <p className="text-sm">
          <b className="text-marigold-ink">{formatNumber(data.nextGoal - data.trees)} to go</b>
          <span className="text-muted"> to the next goal of {formatNumber(data.nextGoal)}</span>
          {daysLeft > 0 && (
            <span className="whitespace-nowrap text-muted">
              {' · '}
              <b className="text-ink tabular-nums">{daysLeft}</b> {daysLeft === 1 ? 'day' : 'days'} left
            </span>
          )}
        </p>
      </div>
      <p className="text-sm text-muted">
        <b className="text-ink tabular-nums">{formatNumber(data.cities)}</b> cities ·{' '}
        <b className="text-ink tabular-nums">{formatNumber(data.waters)}</b> waters
      </p>
    </div>
  );
}

export function StatsChip() {
  const { data, error } = useStats();
  if (!data && error) return null;
  if (!data) return <span className="h-9 w-52 animate-pulse rounded-full bg-surface/80" aria-hidden="true" />;
  const toGo = data.nextGoal - data.trees;
  const progress = Math.min(100, (data.trees / data.nextGoal) * 100);
  return (
    <p className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-full bg-surface px-3.5 py-2 text-xs text-muted shadow-[0_2px_8px_rgb(23_37_28/0.12)]">
      <span>
        <b className="text-ink">
          <CountUp value={data.trees} />
        </b>{' '}
        trees
      </span>
      <span>
        <b className="text-ink">
          <CountUp value={data.cities} />
        </b>{' '}
        cities
      </span>
      <span className="flex items-center gap-2" title={`Next goal: ${formatNumber(data.nextGoal)} trees`}>
        <span className="h-1.5 w-12 overflow-hidden rounded-full bg-marigold-soft" aria-hidden="true">
          <motion.span
            className="block h-full rounded-full bg-marigold"
            initial={{ width: 0 }}
            animate={{ width: `${progress}%` }}
            transition={{ duration: 0.9, ease: [0.25, 1, 0.5, 1] }}
          />
        </span>
        <b className="text-marigold-ink">{formatNumber(toGo)} to next goal</b>
      </span>
      {goalDaysLeft() > 0 && <span>{goalDaysLeft()} days left</span>}
    </p>
  );
}

/** One line of the live feed, rotating every few seconds. */
export function Ticker({ onOpen }: { onOpen: () => void }) {
  const { data } = useActivity();
  const [i, setI] = useState(0);
  const reduced = useReducedMotion();
  const items = (data ?? []).filter((e) => e.type !== 'join').slice(0, 8);

  useEffect(() => {
    if (reduced || items.length < 2) return;
    const t = setInterval(() => setI((n) => (n + 1) % items.length), 4500);
    return () => clearInterval(t);
  }, [reduced, items.length]);

  const e = items[i % Math.max(1, items.length)];
  if (!e) return null;
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex min-h-9 max-w-full items-center gap-2 overflow-hidden rounded-full bg-ink py-2 pr-3.5 pl-3 text-left text-xs text-white shadow-[0_2px_8px_rgb(23_37_28/0.12)]"
      aria-label="Open live activity"
    >
      <span className="relative flex size-2 shrink-0">
        <span className="absolute inset-0 rounded-full bg-[#7bd88f] motion-safe:animate-ping" />
        <span className="relative size-2 rounded-full bg-[#7bd88f]" />
      </span>
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={e.id}
          initial={{ y: 10, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: -10, opacity: 0 }}
          transition={{ duration: 0.22, ease: [0.25, 1, 0.5, 1] }}
          className="min-w-0 truncate"
          aria-live="off"
        >
          <b>{e.actor}</b> {eventText(e)} · <span className="text-white/70">{timeAgo(e.createdAt)}</span>
        </motion.span>
      </AnimatePresence>
    </button>
  );
}
