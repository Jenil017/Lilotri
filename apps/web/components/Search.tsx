'use client';

import { Loader2, MapPin, Search as SearchIcon } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { humanizeError } from '@/lib/api';
import { searchPlaces } from '@/lib/queries';
import type { LngLat } from './MapView';

type Place = Awaited<ReturnType<typeof searchPlaces>>[number];

export function Search({ onPick, className = '' }: { onPick: (at: LngLat) => void; className?: string }) {
  const [q, setQ] = useState('');
  const [results, setResults] = useState<Place[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const listId = useId();
  const inputId = useId();
  const seq = useRef(0);

  useEffect(() => {
    const text = q.trim();
    if (text.length < 3) {
      setResults(null);
      setError(null);
      return;
    }
    const mine = ++seq.current;
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const found = await searchPlaces(text);
        if (mine === seq.current) {
          setResults(found);
          setError(null);
        }
      } catch (err) {
        if (mine === seq.current) setError(humanizeError(err));
      } finally {
        if (mine === seq.current) setLoading(false);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [q]);

  function choose(p: Place) {
    onPick({ lng: p.lng, lat: p.lat });
    setQ(p.name);
    setResults(null);
  }

  const open = results !== null || !!error;

  return (
    <div className={`relative ${className}`}>
      <label htmlFor={inputId} className="sr-only">
        Search a place in Gujarat
      </label>
      <SearchIcon
        className="pointer-events-none absolute top-1/2 left-3 size-[18px] -translate-y-1/2 text-muted"
        aria-hidden="true"
      />
      <input
        id={inputId}
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && results?.[0]) choose(results[0]);
          else if (e.key === 'Escape') setResults(null);
        }}
        placeholder="Search a place in Gujarat"
        autoComplete="off"
        aria-controls={listId}
        className="h-11 w-full rounded-xl border border-transparent bg-ground pr-9 pl-10 text-base outline-none placeholder:text-muted focus:border-field focus:bg-surface"
      />
      {loading && (
        <Loader2
          className="absolute top-1/2 right-3 size-4 -translate-y-1/2 animate-spin text-muted"
          aria-hidden="true"
        />
      )}
      {open && (
        <ul
          id={listId}
          className="absolute inset-x-0 top-[calc(100%+6px)] z-[var(--z-sheet)] max-h-[min(320px,50dvh)] overflow-auto rounded-2xl bg-surface p-1.5 shadow-[var(--shadow-float)]"
        >
          {error && <li className="px-3 py-2.5 text-sm text-muted">{error}</li>}
          {results?.length === 0 && (
            <li className="px-3 py-2.5 text-sm text-muted">No place found in Gujarat for “{q.trim()}”.</li>
          )}
          {results?.map((p) => (
            <li key={`${p.lng},${p.lat}`}>
              <button
                type="button"
                onClick={() => choose(p)}
                className={`flex min-h-11 w-full items-start gap-2.5 rounded-xl px-3 py-2 text-left hover:bg-ground`}
              >
                <MapPin className="mt-0.5 size-4 shrink-0 text-leaf" aria-hidden="true" />
                <span className="min-w-0">
                  <span className="block truncate font-medium">{p.name}</span>
                  {p.sub && <span className="block truncate text-xs text-muted">{p.sub}</span>}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
