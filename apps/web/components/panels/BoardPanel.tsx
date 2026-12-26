'use client';

import { motion } from 'motion/react';
import { type ReactNode, useId, useState } from 'react';
import { formatNumber } from '@/lib/format';
import { useAreaBoard, useCityBoard, useUserBoard } from '@/lib/queries';
import { Avatar } from '../Avatar';
import { Badge, LoadError, Notice, Skeleton } from '../ui';

type Tab = 'cities' | 'areas' | 'people';
const TABS: { id: Tab; label: string }[] = [
  { id: 'cities', label: 'Cities' },
  { id: 'areas', label: 'Areas' },
  { id: 'people', label: 'People' },
];

export function BoardPanel() {
  const [tab, setTab] = useState<Tab>('cities');
  const id = useId();
  return (
    <div className="flex flex-col gap-3">
      <div role="tablist" aria-label="Leaderboard" className="grid grid-cols-3 rounded-xl bg-ground p-1">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            id={`${id}-${t.id}`}
            aria-selected={tab === t.id}
            aria-controls={`${id}-panel`}
            onClick={() => setTab(t.id)}
            className={`relative min-h-10 rounded-lg text-sm font-semibold transition-colors duration-150 ${tab === t.id ? 'text-ink' : 'text-muted hover:text-ink'}`}
          >
            {tab === t.id && (
              <motion.span
                layoutId={`${id}-pill`}
                className="absolute inset-0 rounded-lg bg-surface shadow-sm"
                transition={{ duration: 0.22, ease: [0.25, 1, 0.5, 1] }}
              />
            )}
            <span className="relative">{t.label}</span>
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-${tab}`}>
        {tab === 'cities' && <Cities />}
        {tab === 'areas' && <Areas />}
        {tab === 'people' && <People />}
      </div>
    </div>
  );
}

function Rows({
  loading,
  error,
  onRetry,
  empty,
  children,
}: {
  loading: boolean;
  error: unknown;
  onRetry: () => void;
  empty: boolean;
  children: ReactNode;
}) {
  if (loading) {
    return (
      <div className="flex flex-col gap-2" aria-busy="true">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <Skeleton key={i} className="h-12" />
        ))}
      </div>
    );
  }
  if (error) return <LoadError what="the leaderboard" onRetry={onRetry} />;
  if (empty) return <Notice title="No trees here yet. Be the first." />;
  return <ol className="flex flex-col">{children}</ol>;
}

function Rank({ n }: { n: number }) {
  const top = n <= 3;
  return (
    <span
      className={`grid size-7 shrink-0 place-items-center rounded-full text-xs font-bold tabular-nums ${top ? 'bg-marigold-soft text-marigold-ink' : 'text-muted'}`}
    >
      {n}
    </span>
  );
}

function Counts({ trees, waters }: { trees: number; waters: number }) {
  return (
    <span className="shrink-0 text-right text-sm tabular-nums">
      <b>{formatNumber(trees)}</b> <span className="text-muted">trees</span>
      <span className="block text-xs text-muted">{formatNumber(waters)} waters</span>
    </span>
  );
}

function Cities() {
  const { data, isLoading, error, refetch } = useCityBoard();
  return (
    <Rows loading={isLoading} error={error} onRetry={() => refetch()} empty={!data?.length}>
      {data?.map((c, i) => (
        <li key={c.name} className="flex min-h-14 items-center gap-3 border-b border-line py-2 last:border-0">
          <Rank n={i + 1} />
          <span className="min-w-0 flex-1 truncate font-semibold">{c.name}</span>
          <Counts trees={c.trees} waters={c.waters} />
        </li>
      ))}
    </Rows>
  );
}

function Areas() {
  const cities = useCityBoard();
  const [picked, setPicked] = useState<string | null>(null);
  const city = picked ?? cities.data?.[0]?.name ?? null;
  const { data, isLoading, error, refetch } = useAreaBoard(city);
  const selectId = useId();
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <label htmlFor={selectId} className="text-xs font-semibold text-muted">
          City
        </label>
        <select
          id={selectId}
          value={city ?? ''}
          onChange={(e) => setPicked(e.target.value)}
          disabled={!cities.data?.length}
          className="h-11 rounded-xl border border-field bg-surface px-3 text-base"
        >
          {cities.data?.map((c) => (
            <option key={c.name} value={c.name}>
              {c.name}
            </option>
          ))}
        </select>
      </div>
      <Rows
        loading={isLoading || cities.isLoading}
        error={error ?? cities.error}
        onRetry={() => (cities.error ? cities.refetch() : refetch())}
        empty={!data?.length}
      >
        {data?.map((a, i) => (
          <li key={a.name} className="flex min-h-14 items-center gap-3 border-b border-line py-2 last:border-0">
            <Rank n={i + 1} />
            <span className="min-w-0 flex-1 truncate font-semibold">{a.name}</span>
            <Counts trees={a.trees} waters={a.waters} />
          </li>
        ))}
      </Rows>
    </div>
  );
}

function People() {
  const { data, isLoading, error, refetch } = useUserBoard();
  return (
    <Rows loading={isLoading} error={error} onRetry={() => refetch()} empty={!data?.length}>
      {data?.map((u, i) => (
        <li key={u.username} className="flex min-h-14 items-center gap-3 border-b border-line py-2 last:border-0">
          <Rank n={i + 1} />
          <Avatar id={u.avatar} size={32} />
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-1.5">
              <b className="truncate">{u.username}</b>
              {u.isCreator && <Badge>Creator</Badge>}
            </span>
            <span className="block text-xs text-muted">
              Joined {new Date(u.joinedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
            </span>
          </span>
          <span className="shrink-0 text-right text-sm tabular-nums">
            <b>{formatNumber(u.points)}</b> <span className="text-muted">pts</span>
            <span className="block text-xs text-muted">
              {u.trees} trees · {u.waters} waters
            </span>
          </span>
        </li>
      ))}
    </Rows>
  );
}

/** Desktop left-column summary: top 3 cities and people side by side. */
export function BoardSummary({ onOpenFull }: { onOpenFull: () => void }) {
  const cities = useCityBoard();
  const people = useUserBoard();
  const column = (
    title: string,
    rows: { key: string; label: string; extra?: ReactNode }[] | undefined,
    loading: boolean,
    failed: boolean,
  ) => (
    <div className="flex min-w-0 flex-col gap-1.5">
      <h3 className="text-xs font-semibold text-muted">{title}</h3>
      {loading && [0, 1, 2].map((i) => <Skeleton key={i} className="h-9" />)}
      {!loading && !failed && !rows?.length && <p className="text-sm text-muted">No one yet.</p>}
      <ol className="flex flex-col gap-1">
        {rows?.slice(0, 3).map((r, i) => (
          <li key={r.key} className="flex min-h-9 items-center gap-2 rounded-lg bg-ground px-2 text-sm">
            <Rank n={i + 1} />
            <span className="min-w-0 flex-1 truncate font-semibold">{r.label}</span>
            {r.extra}
          </li>
        ))}
      </ol>
    </div>
  );
  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-3">
        {column(
          'Cities',
          cities.data?.map((c) => ({ key: c.name, label: c.name })),
          cities.isLoading,
          !!cities.error,
        )}
        {column(
          'People',
          people.data?.map((u) => ({
            key: u.username,
            label: u.username,
            extra: u.isCreator ? (
              <span className="size-2 shrink-0 rounded-full bg-leaf" role="img" aria-label="Creator" />
            ) : undefined,
          })),
          people.isLoading,
          !!people.error,
        )}
      </div>
      {(cities.error || people.error) && (
        <LoadError
          what="the leaderboard"
          onRetry={() => {
            if (cities.error) cities.refetch();
            if (people.error) people.refetch();
          }}
        />
      )}
      <button
        type="button"
        onClick={onOpenFull}
        className="min-h-10 self-start rounded-lg px-2 text-sm font-semibold text-leaf hover:bg-leaf-soft"
      >
        Full leaderboard
      </button>
    </div>
  );
}
