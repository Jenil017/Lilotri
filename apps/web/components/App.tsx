'use client';

import { inGujaratBox, LIMITS, type Species } from '@lilotri/shared';
import { Activity, ArrowLeft, Bell, LocateFixed, Minus, Plus, Sprout, Trees, Trophy, User, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { humanizeError } from '@/lib/api';
import { place } from '@/lib/format';
import { useIsDesktop, useIsWide } from '@/lib/media';
import { useMe, usePlant, useTrees } from '@/lib/queries';
import { useToken } from '@/lib/session';
import { shareTree } from '@/lib/shareCard';
import { Avatar } from './Avatar';
import { type Effect, Effects } from './Effects';
import { Logo, LogoMark } from './Logo';
import { type LngLat, type MapHandle, MapView } from './MapView';
import { StatsCard, StatsChip, Ticker } from './Pulse';
import { ActivityPanel } from './panels/ActivityPanel';
import { BoardPanel, BoardSummary } from './panels/BoardPanel';
import { JoinPanel } from './panels/JoinPanel';
import { MePanel } from './panels/MePanel';
import { type Draft, type LocateState, PlantedPanel, PlantPanel } from './panels/PlantPanel';
import { TreePanel } from './panels/TreePanel';
import { Search } from './Search';
import { Sheet } from './Sheet';
import { useToast } from './Toast';
import { Button, IconButton } from './ui';

type Tab = 'activity' | 'board' | 'me';
type View =
  | { kind: Tab }
  | { kind: 'tree'; id: string }
  | { kind: 'plant' }
  | { kind: 'join'; next: 'plant' | 'me' }
  | { kind: 'planted'; id: string; species: Species; place: string };

const TITLES: Record<View['kind'], string> = {
  activity: 'Live in Gujarat',
  board: 'Leaderboard',
  me: 'You',
  tree: 'Tree details',
  plant: "Plant today's tree",
  join: 'Sign in or join',
  planted: 'Planted!',
};

const NAV: { tab: Tab; label: string; icon: typeof Activity }[] = [
  { tab: 'activity', label: 'Activity', icon: Activity },
  { tab: 'board', label: 'Leaders', icon: Trophy },
  { tab: 'me', label: 'You', icon: User },
];

function geolocate(): Promise<LngLat> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error('unsupported'));
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lng: p.coords.longitude, lat: p.coords.latitude }),
      reject,
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 60_000 },
    );
  });
}

export function App() {
  const desktop = useIsDesktop();
  const wide = useIsWide();
  const toast = useToast();
  const token = useToken();
  const { data: trees } = useTrees();
  const { data: me } = useMe();
  const plant = usePlant();
  const map = useRef<MapHandle>(null);

  // Desktop always shows a panel (Activity by default); on phones null means the sheet is closed.
  const [view, setView] = useState<View | null>(null);
  const [lastTab, setLastTab] = useState<Tab>('activity');
  const [draft, setDraft] = useState<Draft>({ species: 'neem', note: '' });
  const [locate, setLocate] = useState<LocateState>('manual');
  const [plantError, setPlantError] = useState<string | null>(null);
  const [effects, setEffects] = useState<Effect[]>([]);
  const effectSeq = useRef(0);

  const shown: View | null = view ?? (desktop ? { kind: wide ? 'me' : lastTab } : null);
  const planting = shown?.kind === 'plant' || (shown?.kind === 'join' && shown.next === 'plant');
  const focusY = desktop || !shown ? 0.5 : planting ? 0.3 : 0.24;

  // ---------- navigation ----------
  const close = useCallback(() => setView(null), []);
  const openTab = (tab: Tab) => {
    setLastTab(tab);
    setView(!desktop && view?.kind === tab ? null : { kind: tab });
  };
  const openTree = useCallback((id: string) => setView({ kind: 'tree', id }), []);
  const signIn = useCallback(() => setView({ kind: 'join', next: 'me' }), []);

  // Selected tree in the URL so it can be shared and survives reload.
  useEffect(() => {
    const id = new URLSearchParams(location.search).get('tree');
    if (id) setView({ kind: 'tree', id });
  }, []);
  useEffect(() => {
    const url = new URL(location.href);
    if (shown?.kind === 'tree') url.searchParams.set('tree', shown.id);
    else url.searchParams.delete('tree');
    if (url.href !== location.href) history.replaceState(null, '', url);
  }, [shown]);

  const burst = useCallback((kind: Effect['kind'], at: LngLat, sp: Species, points?: number) => {
    const p = map.current?.project(at);
    if (!p) return;
    const id = ++effectSeq.current;
    setEffects((e) => [...e, { id, kind, x: p.x, y: p.y, sp, points }]);
    setTimeout(() => setEffects((e) => e.filter((x) => x.id !== id)), 1800);
  }, []);

  // ---------- planting ----------
  const findMe = useCallback(async () => {
    setLocate('locating');
    try {
      const at = await geolocate();
      map.current?.showYou(at);
      if (!inGujaratBox(at.lng, at.lat)) {
        setLocate('manual');
        toast('You seem to be outside Gujarat. Drag the map to a spot in Gujarat.');
        return;
      }
      map.current?.flyTo(at, 17.5);
      setLocate('found');
    } catch {
      setLocate('manual');
    }
  }, [toast]);

  function startPlant() {
    setPlantError(null);
    if (me && me.today.plantsLeft === 0) {
      setView({ kind: 'plant' });
      return;
    }
    setView({ kind: 'plant' });
    void findMe();
  }

  async function submitPlant() {
    const spot = map.current?.pinLngLat();
    if (!spot) return;
    if ((map.current?.zoom() ?? 0) < 15) {
      setPlantError(null);
      map.current?.flyTo(spot, 17);
      toast('Zoomed in so your tree lands on the exact spot. Check the pin and tap Plant again.');
      return;
    }
    if (!inGujaratBox(spot.lng, spot.lat)) return setPlantError('Trees can only be planted in Gujarat.');
    if (!token) return setView({ kind: 'join', next: 'plant' });
    setPlantError(null);
    try {
      const res = await plant.mutateAsync({
        species: draft.species,
        lat: spot.lat,
        lng: spot.lng,
        note: draft.note.trim() || undefined,
      });
      burst('plant', spot, draft.species);
      setDraft((d) => ({ ...d, note: '' }));
      setView({ kind: 'planted', id: res.tree.id, species: draft.species, place: place(res.area, res.city) });
    } catch (err) {
      setPlantError(humanizeError(err));
    }
  }

  // ---------- map fabs ----------
  async function locateMe() {
    try {
      const at = await geolocate();
      map.current?.showYou(at);
      map.current?.flyTo(at, 15);
    } catch {
      toast('Location is off. Turn it on in your browser to jump to where you are.');
    }
  }

  function findMyTree() {
    if (!token) return toast('Plant your first tree and it shows up here.', { label: 'Plant', run: startPlant });
    if (me?.latestTree) return openTree(me.latestTree.id);
    toast("You haven't planted a tree yet.", { label: 'Plant', run: startPlant });
  }

  // ---------- panel content ----------
  function panel(v: View): ReactNode {
    switch (v.kind) {
      case 'activity':
        return <ActivityPanel onOpenTree={openTree} />;
      case 'board':
        return <BoardPanel />;
      case 'me':
        return <MePanel onJoin={startPlant} onSignIn={signIn} onOpenTree={openTree} />;
      case 'tree':
        return (
          <TreePanel
            key={v.id}
            id={v.id}
            onLoaded={(at) => map.current?.flyTo(at)}
            onWatered={(at, points) => {
              const sp = trees?.find((t) => t.id === v.id)?.sp ?? 'neem';
              burst('water', at, sp, points);
            }}
            onJoin={startPlant}
          />
        );
      case 'plant':
        return (
          <PlantPanel
            draft={draft}
            onDraft={setDraft}
            locate={locate}
            onLocate={findMe}
            onSubmit={submitPlant}
            pending={plant.isPending}
            error={plantError}
            plantsLeft={me?.today.plantsLeft}
          />
        );
      case 'join':
        return <JoinPanel species={draft.species} onDone={() => setView({ kind: v.next })} />;
      case 'planted':
        return (
          <PlantedPanel
            species={v.species}
            place={v.place}
            onView={() => openTree(v.id)}
            onShare={() =>
              shareTree({ species: v.species, stage: 0, place: v.place, treeId: v.id, mine: true }).then(
                (r) => r === 'copied' && toast('Link copied'),
              )
            }
          />
        );
    }
  }

  const back =
    shown && (shown.kind === 'tree' || shown.kind === 'join' || shown.kind === 'planted')
      ? () => setView(desktop ? null : { kind: lastTab })
      : undefined;
  const plantsLeft = token ? me?.today.plantsLeft : LIMITS.plantsPerDay;
  const unread = me?.unread ?? 0;

  const mapArea = (
    <div className={desktop ? 'absolute inset-0' : 'relative min-w-0 flex-1'}>
      <MapView
        ref={map}
        trees={trees ?? []}
        selectedId={shown?.kind === 'tree' ? shown.id : null}
        onSelect={openTree}
        focusY={focusY}
        pin={planting}
      />
      <Effects effects={effects} />
    </div>
  );

  // ---------- desktop: top bar + (stats column) + map card + context panel ----------
  if (desktop) {
    const active = shown!;
    const isDefault = view === null;
    const showTabs = !wide && (active.kind === 'activity' || active.kind === 'board' || active.kind === 'me');
    const card = 'rounded-3xl border border-line bg-surface';
    return (
      <main className="fixed inset-0 flex flex-col bg-ground">
        <header className="flex h-16 shrink-0 items-center gap-3 border-b border-line bg-surface px-5">
          <Logo />
          <Search className="ml-6 w-[min(420px,40vw)]" onPick={(at) => map.current?.flyTo(at, 15)} />
          <span className="flex-1" />
          {token && me ? (
            <>
              <IconButton
                label={unread ? `${unread} new notifications` : 'Notifications'}
                onClick={() => openTab('me')}
              >
                <Bell className="size-5" aria-hidden="true" />
                {unread > 0 && (
                  <span className="absolute top-2.5 right-2.5 size-2 rounded-full bg-marigold" aria-hidden="true" />
                )}
              </IconButton>
              <button
                type="button"
                onClick={() => openTab('me')}
                className="flex min-h-11 items-center gap-2 rounded-xl px-2 text-sm font-semibold hover:bg-ground"
              >
                <Avatar id={me.user.avatar} size={32} />
                <span className="max-w-[16ch] truncate">{me.user.username}</span>
                <span className="text-muted tabular-nums">{me.user.points} pts</span>
              </button>
            </>
          ) : token ? null : (
            <Button variant="secondary" onClick={signIn}>
              Sign in
            </Button>
          )}
        </header>

        <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_380px] gap-4 p-4 xl:grid-cols-[320px_minmax(0,1fr)_380px]">
          {wide && (
            <aside className="flex min-h-0 flex-col gap-4" aria-label="Gujarat at a glance">
              <section className={`${card} p-5`}>
                <StatsCard />
              </section>
              <section className={`${card} p-5`} aria-labelledby="lb-h">
                <h2 id="lb-h" className="mb-3 font-brand text-lg font-bold">
                  Leaderboard
                </h2>
                <BoardSummary onOpenFull={() => openTab('board')} />
              </section>
              <section className={`${card} flex min-h-0 flex-1 flex-col`} aria-labelledby="act-h">
                <h2 id="act-h" className="flex items-center gap-2 px-5 pt-4 pb-2 font-brand text-lg font-bold">
                  Live activity
                  <span className="size-2 rounded-full bg-[#3fb950] motion-safe:animate-pulse" aria-hidden="true" />
                </h2>
                <div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto px-5 pb-4">
                  <ActivityPanel onOpenTree={openTree} />
                </div>
              </section>
            </aside>
          )}

          <section className={`${card} relative min-h-0 overflow-hidden`} aria-label="Map">
            {mapArea}
            <div className="pointer-events-none absolute inset-x-4 top-4 z-[var(--z-chrome)] flex items-start gap-3">
              <div className="flex min-w-0 max-w-[360px] flex-1 flex-col items-start gap-2 [&>*]:pointer-events-auto">
                {!wide && (
                  <>
                    <StatsChip />
                    <Ticker onOpen={() => openTab('activity')} />
                  </>
                )}
              </div>
              <div className="pointer-events-auto ml-auto flex shrink-0 items-center gap-2 whitespace-nowrap">
                <PlantCta onClick={startPlant} active={active.kind === 'plant'} plantsLeft={plantsLeft} />
              </div>
            </div>
            <MapFabs desktop onZoom={(d) => map.current?.zoomBy(d)} onFindTree={findMyTree} />
          </section>

          <aside className={`${card} flex min-h-0 flex-col`} aria-labelledby="panel-h">
            {showTabs ? (
              <nav aria-label="Sections" className="grid shrink-0 grid-cols-3 gap-1 border-b border-line px-3 pt-2">
                {NAV.map(({ tab, label, icon: Icon }) => {
                  const on = active.kind === tab;
                  return (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => openTab(tab)}
                      aria-current={on ? 'page' : undefined}
                      className={`relative flex min-h-11 items-center justify-center gap-1.5 text-sm font-semibold transition-colors duration-150 ${on ? 'text-leaf-dark' : 'text-muted hover:text-ink'}`}
                    >
                      <Icon className="size-4" aria-hidden="true" />
                      {label}
                      {on && (
                        <motion.span
                          layoutId="nav-underline"
                          className="absolute inset-x-3 -bottom-px h-0.5 rounded-full bg-leaf"
                        />
                      )}
                    </button>
                  );
                })}
              </nav>
            ) : null}
            <div className="flex min-h-14 shrink-0 items-center gap-1 px-4 pt-2">
              {back && (
                <IconButton label="Back" onClick={back} className="-ml-1">
                  <ArrowLeft className="size-5" aria-hidden="true" />
                </IconButton>
              )}
              <h2 id="panel-h" className="flex-1 px-1 font-brand text-xl font-bold">
                {TITLES[active.kind]}
              </h2>
              {!isDefault && !back && (
                <IconButton label="Close" onClick={close}>
                  <X className="size-5" aria-hidden="true" />
                </IconButton>
              )}
            </div>
            <div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto px-5 pt-1 pb-6">
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={active.kind === 'tree' ? `tree-${active.id}` : active.kind}
                  initial={{ opacity: 0, x: 12 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -8 }}
                  transition={{ duration: 0.18, ease: [0.25, 1, 0.5, 1] }}
                >
                  {panel(active)}
                </motion.div>
              </AnimatePresence>
            </div>
          </aside>
        </div>
      </main>
    );
  }

  // ---------- phone: full-screen map + floating search + dock + sheet ----------
  return (
    <main className="fixed inset-0 flex">
      {mapArea}
      <div className="pointer-events-none fixed inset-x-0 top-0 z-[var(--z-chrome)] flex flex-col gap-2 px-3 pt-[max(12px,env(safe-area-inset-top))]">
        <div className="pointer-events-auto flex items-center gap-2 rounded-2xl bg-surface p-1.5 pl-2.5 shadow-[var(--shadow-float)]">
          <LogoMark size={24} />
          <Search className="min-w-0 flex-1" onPick={(at) => map.current?.flyTo(at, 15)} />
        </div>
        <AnimatePresence>
          {!shown && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18 }}
              className="pointer-events-auto flex max-w-full flex-col items-start gap-2"
            >
              <StatsChip />
              <Ticker onOpen={() => openTab('activity')} />
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {!shown && <MapFabs onFindTree={findMyTree} onLocate={locateMe} />}

      <nav
        aria-label="Sections"
        className="fixed inset-x-0 bottom-0 z-[var(--z-chrome)] grid grid-cols-5 items-end border-t border-line bg-surface px-1 pt-1 pb-[max(6px,env(safe-area-inset-bottom))]"
      >
        <DockButton
          label="Activity"
          icon={Activity}
          on={shown?.kind === 'activity'}
          onClick={() => openTab('activity')}
        />
        <DockButton label="Leaders" icon={Trophy} on={shown?.kind === 'board'} onClick={() => openTab('board')} />
        <div className="flex justify-center">
          <motion.button
            type="button"
            onClick={startPlant}
            whileTap={{ scale: 0.94 }}
            className="relative -mt-6 grid size-16 place-items-center rounded-full bg-leaf text-white shadow-[0_6px_16px_rgb(30_107_63/0.4)] ring-4 ring-surface"
            aria-label={plantsLeft === 0 ? 'Planted today' : 'Plant a tree'}
          >
            <Sprout className="size-7" aria-hidden="true" />
            {plantsLeft !== undefined && plantsLeft > 0 && (
              <span className="absolute -top-1 -right-2 rounded-full bg-marigold px-1.5 py-0.5 text-[12px] font-bold text-ink">
                {plantsLeft} left
              </span>
            )}
          </motion.button>
        </div>
        <DockButton label="You" icon={User} on={shown?.kind === 'me'} onClick={() => openTab('me')} dot={unread > 0} />
        <DockButton label="My tree" icon={Trees} onClick={findMyTree} />
      </nav>

      <Sheet
        open={!!shown}
        title={shown ? TITLES[shown.kind] : ''}
        titleHidden={shown?.kind === 'tree'}
        compact={shown?.kind === 'plant'}
        onClose={close}
        onBack={back}
      >
        {shown && panel(shown)}
      </Sheet>
    </main>
  );
}

function PlantCta({
  onClick,
  active,
  plantsLeft,
}: {
  onClick: () => void;
  active: boolean;
  plantsLeft: number | undefined;
}) {
  const done = plantsLeft === 0;
  return (
    <motion.button
      type="button"
      onClick={onClick}
      whileTap={{ scale: 0.98 }}
      aria-pressed={active}
      className={`flex min-h-12 items-center justify-center gap-2 rounded-xl px-4 font-semibold transition-colors duration-150 ${done ? 'bg-leaf-soft text-leaf-dark' : 'bg-leaf text-white hover:bg-leaf-dark'}`}
    >
      <Sprout className="size-5" aria-hidden="true" />
      {done ? 'Planted today. Next tree tomorrow' : "Plant today's tree"}
      {!done && plantsLeft !== undefined && (
        <span className="rounded-full bg-marigold px-2 py-0.5 text-xs font-bold text-ink">{plantsLeft} left</span>
      )}
    </motion.button>
  );
}

function DockButton({
  label,
  icon: Icon,
  on,
  onClick,
  dot,
}: {
  label: string;
  icon: typeof Activity;
  on?: boolean;
  onClick: () => void;
  dot?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      className={`relative flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-xl text-[12px] font-semibold transition-colors duration-150 ${on ? 'text-leaf' : 'text-muted'}`}
    >
      <Icon className="size-[22px]" aria-hidden="true" />
      {label}
      {dot && (
        <span
          className="absolute top-2 right-[calc(50%-16px)] size-2 rounded-full bg-marigold"
          role="img"
          aria-label="New notifications"
        />
      )}
    </button>
  );
}

function MapFabs({
  desktop,
  onZoom,
  onFindTree,
  onLocate,
}: {
  desktop?: boolean;
  onZoom?: (d: number) => void;
  onFindTree: () => void;
  onLocate?: () => void;
}) {
  const fab = 'size-12 rounded-2xl bg-surface shadow-[var(--shadow-float)] hover:bg-surface';
  return (
    <div
      className={`z-[var(--z-chrome)] flex flex-col gap-2 ${desktop ? 'absolute right-4 bottom-10' : 'fixed right-3 bottom-[calc(124px+env(safe-area-inset-bottom))]'}`}
    >
      {desktop && onZoom && (
        <div className="flex flex-col overflow-hidden rounded-2xl bg-surface shadow-[var(--shadow-float)]">
          <IconButton label="Zoom in" onClick={() => onZoom(1)} className="size-12 rounded-none">
            <Plus className="size-5" aria-hidden="true" />
          </IconButton>
          <span className="mx-2 h-px bg-line" />
          <IconButton label="Zoom out" onClick={() => onZoom(-1)} className="size-12 rounded-none">
            <Minus className="size-5" aria-hidden="true" />
          </IconButton>
        </div>
      )}
      {desktop && (
        <IconButton label="Find my tree" onClick={onFindTree} className={fab}>
          <Trees className="size-5 text-leaf" aria-hidden="true" />
        </IconButton>
      )}
      {onLocate && (
        <IconButton label="Go to my location" onClick={onLocate} className={fab}>
          <LocateFixed className="size-5 text-water" aria-hidden="true" />
        </IconButton>
      )}
    </div>
  );
}
