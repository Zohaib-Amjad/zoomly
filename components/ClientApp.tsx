'use client';
import dynamic from 'next/dynamic';

// The app keeps everything in the browser (localStorage) and routes on the URL hash, so it renders on the client only.
const App = dynamic(() => import('./App'), { ssr: false, loading: () => <p className="p-8 text-muted">Loading Zoomly…</p> });

export default function ClientApp() {
  return <App />;
}
