'use client';

import { GUJARAT_BOUNDS, type TreePoint } from '@lilotri/shared';
import { type GeoJSONSource, Map as MapLibre, Marker, setWorkerUrl } from 'maplibre-gl';

import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { ALL_SPRITES, spriteId } from '@/lib/sprites';

export type LngLat = { lng: number; lat: number };
export type MapHandle = {
  /** Fly so `to` lands at the focus point (above the phone sheet, under the planting pin). */
  flyTo: (to: LngLat, zoom?: number) => void;
  zoomBy: (delta: number) => void;
  /** Screen position (relative to the map container) of a coordinate. */
  project: (at: LngLat) => { x: number; y: number } | null;
  /** The coordinate under the planting pin's tip. */
  pinLngLat: () => LngLat | null;
  zoom: () => number;
  showYou: (at: LngLat) => void;
};

type Props = {
  trees: TreePoint[];
  selectedId: string | null;
  onSelect: (id: string, at: LngLat) => void;
  /** Fraction of the map height where the point of interest should sit (0.5 = centre). */
  focusY: number;
  /** Show the planting pin at the focus point. */
  pin: boolean;
};

// The bundler moves maplibre into a chunk, so its sibling worker file can't be found by URL.
// `pnpm copy-worker` (run before dev/build) serves it from public/.
setWorkerUrl('/maplibre-gl-worker.mjs');

const PAD = 1.2;
const BOUNDS: [[number, number], [number, number]] = [
  [GUJARAT_BOUNDS.west - PAD, GUJARAT_BOUNDS.south - PAD],
  [GUJARAT_BOUNDS.east + PAD, GUJARAT_BOUNDS.north + PAD],
];
const EMPTY = { type: 'FeatureCollection' as const, features: [] };

function toGeoJson(trees: TreePoint[]) {
  return {
    type: 'FeatureCollection' as const,
    features: trees.map((t) => ({
      type: 'Feature' as const,
      id: t.id,
      geometry: { type: 'Point' as const, coordinates: [t.lng, t.lat] },
      properties: { id: t.id, icon: spriteId(t.sp, t.stage, t.wilted) },
    })),
  };
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image(64, 72);
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = url;
  });
}

export const MapView = forwardRef<MapHandle, Props>(function MapView(
  { trees, selectedId, onSelect, focusY, pin },
  ref,
) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<MapLibre | null>(null);
  const ready = useRef(false);
  const you = useRef<Marker | null>(null);
  const latest = useRef({ trees, selectedId, onSelect, focusY });
  latest.current = { trees, selectedId, onSelect, focusY };

  // biome-ignore lint/correctness/useExhaustiveDependencies: create the map once; sync() reads props through refs
  useEffect(() => {
    if (!box.current) return;
    const m = new MapLibre({
      container: box.current,
      style: 'https://tiles.openfreemap.org/styles/liberty',
      // Frame the whole state whatever the container size (phone, map card).
      bounds: [
        [GUJARAT_BOUNDS.west, GUJARAT_BOUNDS.south],
        [GUJARAT_BOUNDS.east, GUJARAT_BOUNDS.north],
      ],
      fitBoundsOptions: { padding: 24 },
      minZoom: 5.2,
      maxZoom: 18.5,
      maxBounds: BOUNDS,
      attributionControl: { compact: true },
      dragRotate: false,
      pitchWithRotate: false,
    });
    m.touchZoomRotate.disableRotation();
    map.current = m;

    m.on('load', async () => {
      await Promise.all(
        ALL_SPRITES.map(async (s) => {
          if (!m.hasImage(s.id)) m.addImage(s.id, await loadImage(s.url), { pixelRatio: 2 });
        }),
      );
      m.addSource('trees', {
        type: 'geojson',
        data: toGeoJson(latest.current.trees),
        cluster: true,
        clusterRadius: 44,
        clusterMaxZoom: 13,
      });
      m.addSource('selected', { type: 'geojson', data: EMPTY });
      m.addLayer({
        id: 'selected',
        type: 'circle',
        source: 'selected',
        paint: {
          'circle-radius': 24,
          'circle-color': 'rgba(233,162,27,0.22)',
          'circle-stroke-color': '#e9a21b',
          'circle-stroke-width': 2.5,
          'circle-translate': [0, -14],
        },
      });
      m.addLayer({
        id: 'clusters',
        type: 'circle',
        source: 'trees',
        filter: ['has', 'point_count'],
        paint: {
          'circle-color': '#1e6b3f',
          'circle-stroke-color': '#ffffff',
          'circle-stroke-width': 3,
          'circle-radius': ['step', ['get', 'point_count'], 16, 10, 20, 50, 25],
        },
      });
      m.addLayer({
        id: 'cluster-count',
        type: 'symbol',
        source: 'trees',
        filter: ['has', 'point_count'],
        layout: { 'text-field': ['get', 'point_count_abbreviated'], 'text-font': ['Noto Sans Bold'], 'text-size': 13 },
        paint: { 'text-color': '#ffffff' },
      });
      m.addLayer({
        id: 'trees',
        type: 'symbol',
        source: 'trees',
        filter: ['!', ['has', 'point_count']],
        layout: {
          'icon-image': ['get', 'icon'],
          'icon-anchor': 'bottom',
          'icon-allow-overlap': true,
          'icon-size': ['interpolate', ['linear'], ['zoom'], 8, 0.7, 15, 1.15, 18, 1.5],
        },
      });

      m.on('click', 'clusters', async (e) => {
        const f = e.features?.[0];
        if (f?.geometry.type !== 'Point') return;
        const source = m.getSource<GeoJSONSource>('trees');
        const zoom = await source?.getClusterExpansionZoom(f.properties.cluster_id as number);
        m.easeTo({ center: f.geometry.coordinates as [number, number], zoom: zoom ?? m.getZoom() + 2 });
      });
      m.on('click', 'trees', (e) => {
        const f = e.features?.[0];
        if (f?.geometry.type !== 'Point') return;
        const [lng, lat] = f.geometry.coordinates as [number, number];
        latest.current.onSelect(String(f.properties.id), { lng, lat });
      });
      for (const layer of ['clusters', 'trees']) {
        m.on('mouseenter', layer, () => {
          m.getCanvas().style.cursor = 'pointer';
        });
        m.on('mouseleave', layer, () => {
          m.getCanvas().style.cursor = '';
        });
      }
      ready.current = true;
      sync();
    });

    return () => {
      ready.current = false;
      m.remove();
      map.current = null;
    };
  }, []);

  function sync() {
    const m = map.current;
    if (!m || !ready.current) return;
    const { trees: t, selectedId: sel } = latest.current;
    m.getSource<GeoJSONSource>('trees')?.setData(toGeoJson(t));
    const chosen = sel ? t.find((x) => x.id === sel) : undefined;
    m.getSource<GeoJSONSource>('selected')?.setData(
      chosen
        ? {
            type: 'FeatureCollection',
            features: [
              { type: 'Feature', geometry: { type: 'Point', coordinates: [chosen.lng, chosen.lat] }, properties: {} },
            ],
          }
        : EMPTY,
    );
  }
  // biome-ignore lint/correctness/useExhaustiveDependencies: sync reads the latest props through a ref
  useEffect(sync, [trees, selectedId]);

  useImperativeHandle(ref, () => ({
    flyTo: (to, zoom) => {
      const m = map.current;
      if (!m) return;
      m.flyTo({
        center: [to.lng, to.lat],
        zoom: zoom ?? Math.max(m.getZoom(), 15),
        offset: [0, (latest.current.focusY - 0.5) * m.getCanvas().clientHeight],
        speed: 1.6,
      });
    },
    zoomBy: (delta) => map.current?.easeTo({ zoom: map.current.getZoom() + delta, duration: 220 }),
    project: (at) => {
      const p = map.current?.project([at.lng, at.lat]);
      return p ? { x: p.x, y: p.y } : null;
    },
    pinLngLat: () => {
      const m = map.current;
      if (!m) return null;
      const canvas = m.getCanvas();
      const p = m.unproject([canvas.clientWidth / 2, canvas.clientHeight * latest.current.focusY]);
      return { lng: p.lng, lat: p.lat };
    },
    zoom: () => map.current?.getZoom() ?? 0,
    showYou: (at) => {
      if (!map.current) return;
      if (!you.current) {
        const dot = document.createElement('div');
        dot.className =
          'size-4 rounded-full border-[3px] border-white bg-water shadow-[0_0_0_6px_rgb(31_111_197/0.25)]';
        dot.setAttribute('aria-label', 'You are here');
        you.current = new Marker({ element: dot });
      }
      you.current.setLngLat([at.lng, at.lat]).addTo(map.current);
    },
  }));

  return (
    <div className="absolute inset-0" role="region" aria-label="Map of Gujarat with planted trees">
      <div ref={box} className="absolute inset-0" />
      {pin && <PlantPin top={focusY} />}
    </div>
  );
});

function PlantPin({ top }: { top: number }) {
  return (
    <div
      className="pointer-events-none absolute left-1/2 z-[1] -translate-x-1/2 -translate-y-full"
      style={{ top: `${top * 100}%` }}
    >
      <svg
        width="44"
        height="52"
        viewBox="0 0 48 56"
        aria-hidden="true"
        className="drop-shadow-[0_6px_6px_rgb(0_0_0/0.3)] motion-safe:animate-[pin-bob_1.6s_ease-in-out_infinite]"
      >
        <path
          d="M24 54C24 54 5 36 5 22a19 19 0 0 1 38 0c0 14-19 32-19 32z"
          fill="#1e6b3f"
          stroke="#fff"
          strokeWidth="2"
        />
        <path d="M24 36V21" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
        <path d="M24 27c-6 0-10-4-10-10 6 0 10 4 10 10z" fill="#fff" />
        <path d="M24 22c0-7 4-11 11-11 0 7-4 11-11 11z" fill="#e9a21b" />
      </svg>
      <span className="absolute top-full left-1/2 size-2 -translate-x-1/2 -translate-y-1 rounded-full bg-ink/40 blur-[1px]" />
    </div>
  );
}
