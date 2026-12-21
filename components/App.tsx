'use client';
import { Suspense, useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { DEMO, ZoomlyContext, type Sampler, type ServerInfo, type Zoomly } from '../client/context';
import { TOOLS, toolById } from './tools';
import { VIEWS } from './views';
import { Tag, cx } from './ui';

declare global {
  // Artifact runtime on the preview page.
  // eslint-disable-next-line no-var
  var claude: { use?: (cap: string) => Promise<unknown> } | undefined;
}

const subscribeHash = (fn: () => void) => { window.addEventListener('hashchange', fn); return () => window.removeEventListener('hashchange', fn); };
const hashId = () => (location.hash || '#overview').slice(1);

function Logo() {
  return (
    <span aria-hidden="true" className="grid size-9 place-items-center rounded-[10px] bg-brand text-white">
      <svg viewBox="0 0 32 32" className="size-6"><circle cx="14" cy="14" r="9" fill="none" stroke="currentColor" strokeWidth="3.2" /><path d="M21 21l7 7" stroke="currentColor" strokeWidth="3.6" strokeLinecap="round" /><path d="M10 16l3-4 3 2 3-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
    </span>
  );
}

function Nav({ active, onPick }: { active: string; onPick: () => void }) {
  let group = '';
  const out: React.ReactNode[] = [];
  for (const t of TOOLS) {
    if (t.group && t.group !== group) { group = t.group; out.push(<div key={'g' + group} className="mx-3 mt-3.5 mb-1 text-[13px] font-semibold text-muted">{group}</div>); }
    if (!t.group) group = '';
    const on = t.id === active;
    out.push(
      <a key={t.id} href={'#' + t.id} onClick={onPick} aria-current={on ? 'page' : undefined}
        className={cx('flex min-h-11 items-center justify-between gap-2 rounded-[10px] px-3 py-2.5 font-medium no-underline', t.group && 'pl-[22px]', on ? 'bg-brand text-white [&_span:last-child]:bg-white/20 [&_span:last-child]:text-white' : 'text-ink hover:bg-soft')}>
        <span>{t.name}</span>{t.order && <Tag live>Live</Tag>}
      </a>,
    );
    if (t.id === 'overview') out.push(<div key="kits" className="mx-3 mt-3.5 mb-1 text-[13px] font-semibold text-muted">Toolkits</div>);
  }
  return <>{out}</>;
}

export default function App() {
  const id = useSyncExternalStore(subscribeHash, hashId, () => 'overview');
  const tool = toolById(id);
  const [menu, setMenu] = useState(false);
  const [server, setServerState] = useState<ServerInfo>({ gscConfigured: false, gscConnected: false, aiEngines: [] });
  const [preview, setPreview] = useState<Sampler | null>(null);
  const setServer = useCallback((s: Partial<ServerInfo>) => setServerState((p) => ({ ...p, ...s })), []);

  useEffect(() => {
    if (!DEMO) {
      fetch('api/config').then((r) => (r.ok ? r.json() : null)).then((j) => j && setServer(j)).catch(() => {});
    } else if (globalThis.claude?.use) {
      // In the preview page, Claude can answer AI checks and write content. It may take a while to become available.
      globalThis.claude.use('sample').then((s) => setPreview(() => s as Sampler)).catch(() => {});
    }
  }, [setServer]);

  useEffect(() => {
    document.title = tool.id === 'overview' ? 'Zoomly' : `${tool.name} · Zoomly`;
    window.scrollTo(0, 0);
    document.getElementById('main')?.focus({ preventScroll: true });
  }, [tool.id, tool.name]);

  const ctx: Zoomly = useMemo(() => ({ demo: DEMO, server, preview, setServer }), [server, preview, setServer]);
  const View = VIEWS[tool.id];

  return (
    <ZoomlyContext.Provider value={ctx}>
      <div className="grid min-h-screen lg:grid-cols-[250px_minmax(0,1fr)]">
        <aside className="sticky top-0 z-10 flex flex-row flex-wrap items-center justify-between gap-3.5 border-b border-line bg-white px-4 py-3 lg:h-screen lg:flex-col lg:flex-nowrap lg:items-stretch lg:justify-start lg:overflow-auto lg:border-r lg:border-b-0 lg:px-4 lg:py-[22px]">
          <a href="#overview" className="flex items-center gap-2.5 font-head text-[22px] font-bold text-ink no-underline"><Logo />Zoomly</a>
          <button type="button" className="inline-flex min-h-11 items-center rounded-[10px] border-[1.5px] border-line bg-white px-4 py-2 font-semibold lg:hidden" aria-expanded={menu} aria-controls="nav" onClick={() => setMenu((m) => !m)}>Menu</button>
          <nav id="nav" aria-label="Tools" className={cx('w-full lg:block', menu ? 'block' : 'hidden')}><Nav active={tool.id} onPick={() => setMenu(false)} /></nav>
          <p className="mt-auto hidden text-[13px] text-muted lg:block">{DEMO ? 'Preview build. Live crawling, Google sign-in and news search run in the full app.' : 'Zoomly v0.2'}</p>
        </aside>
        <main id="main" tabIndex={-1} className="w-full max-w-[1240px] px-[clamp(16px,3vw,44px)] pt-7 pb-16 outline-none">
          <Suspense fallback={<p className="text-muted">Loading…</p>}>
            <View key={tool.id} />
          </Suspense>
        </main>
      </div>
    </ZoomlyContext.Provider>
  );
}
