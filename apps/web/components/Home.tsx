'use client';

import dynamic from 'next/dynamic';

// The map needs WebGL and window: render the app on the client only, with a calm placeholder meanwhile.
const App = dynamic(() => import('./App').then((m) => m.App), {
  ssr: false,
  loading: () => (
    <div className="fixed inset-0 bg-ground" role="status">
      <span className="sr-only">Loading map</span>
    </div>
  ),
});

export function Home() {
  return <App />;
}
