'use client';
import { useEffect, useState } from 'react';
import { api, useZoomly } from '../../client/context';
import { readStore, useStored, writeStore } from '../../client/store';
import { Button, Card, FileDrop, Grid, Input, LineChart, LinkButton, Muted, Notice, PageHead, Row, Section, Select, Tabs } from '../ui';
import { GscSource, GscStats } from '../seo/GscStats';
import { importFiles, type GscData, type GscRow } from '../seo/gsc';
import { fmt, pct } from '../../core/format';

type Status = { tone: 'ok' | 'err' | 'muted'; text: string } | null;
type Site = { url: string; permission: string };

function StatusLine({ s }: { s: Status }) {
  if (!s) return null;
  return s.tone === 'muted' ? <p className="text-muted" role="status">{s.text}</p> : <Notice tone={s.tone}>{s.text}</Notice>;
}

/** Site picker, date range and Disconnect, for a server signed in to Google. */
function Connected({ onData, onStatus }: { onData: (d: GscData) => void; onStatus: (s: Status) => void }) {
  const { setServer } = useZoomly();
  const [sites, setSites] = useState<Site[] | null>(null);
  const [site, setSite] = useState('');
  const [days, setDays] = useState('28');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    api<{ sites: Site[] }>('gsc-data').then((j) => {
      if (!live) return;
      setSites(j.sites);
      const saved = readStore('gscSite', '');
      setSite(saved && j.sites.some((s) => s.url === saved) ? saved : j.sites[0]?.url || '');
    }).catch((e: Error) => { if (live) { setSites([]); onStatus({ tone: 'err', text: e.message }); } });
    return () => { live = false; };
  }, [onStatus]);

  const load = async () => {
    if (!site) return;
    writeStore('gscSite', site);
    setBusy(true);
    onStatus({ tone: 'muted', text: 'Loading from Google…' });
    try {
      const d = await api<GscData>(`gsc-data?site=${encodeURIComponent(site)}&days=${days}`);
      onData(d);
      onStatus(null);
    } catch (e) { onStatus({ tone: 'err', text: (e as Error).message }); }
    finally { setBusy(false); }
  };

  return (
    <Row>
      <Select aria-label="Property" className="w-auto" value={site} onChange={(e) => setSite(e.target.value)} disabled={!sites}>
        {!sites ? <option>Loading your sites…</option>
          : sites.length ? sites.map((s) => <option key={s.url} value={s.url}>{s.url}</option>)
            : <option value="">No sites in this Google account</option>}
      </Select>
      <Select aria-label="Date range" className="w-auto" value={days} onChange={(e) => setDays(e.target.value)}>
        {[7, 28, 90, 180].map((n) => <option key={n} value={n}>Last {n} days</option>)}
      </Select>
      <Button onClick={load} disabled={busy || !site}>Load data</Button>
      <Button kind="ghost" onClick={async () => { await fetch('api/gsc-logout', { method: 'POST' }).catch(() => null); setServer({ gscConnected: false }); }}>Disconnect</Button>
    </Row>
  );
}

type Tab = 'queries' | 'chances' | 'pages' | 'countries' | 'devices';
type SortKey = 'clicks' | 'impressions' | 'ctr' | 'position';
const TABS: Array<[Tab, string]> = [['queries', 'Queries'], ['chances', 'Quick wins'], ['pages', 'Pages'], ['countries', 'Countries'], ['devices', 'Devices']];
const LABEL: Record<Tab, string> = { queries: 'Query', pages: 'Page', countries: 'Country', devices: 'Device', chances: 'Query' };

function GscReport({ d }: { d: GscData }) {
  const [tab, setTab] = useState<Tab>('queries');
  const [sort, setSort] = useState<SortKey>('clicks');
  const [filter, setFilter] = useState('');
  const f = filter.toLowerCase();
  const match = (r: GscRow) => !f || r.key.toLowerCase().includes(f);
  const by = (a: GscRow, b: GscRow) => (sort === 'position' ? a.position - b.position : b[sort] - a[sort]);
  const list = tab === 'chances'
    ? (d.queries || []).filter((r) => r.position >= 4 && r.position <= 20 && r.impressions >= 10 && match(r)).sort(by)
    : (d[tab] || []).filter(match).sort(by);
  const th = (k: SortKey, l: string) => (
    <th scope="col" className="num" aria-sort={sort === k ? (k === 'position' ? 'ascending' : 'descending') : undefined}>
      <button type="button" className="cursor-pointer border-0 bg-transparent p-0 font-semibold text-muted" onClick={() => setSort(k)} aria-label={`Sort by ${l}`}>{l}{sort === k ? ' \u2193' : ''}</button>
    </th>
  );
  return (
    <>
      <GscSource d={d} />
      <GscStats d={d} long />
      {(d.dates || []).length > 0 && (
        <Section><Card>
          <LineChart rows={d.dates} label="Clicks and impressions by day" series={[
            { key: 'impressions', label: 'Impressions', color: 'var(--color-brand-mist)', width: 2 },
            { key: 'clicks', label: 'Clicks', color: 'var(--color-brand)', width: 2.5 },
          ]} />
        </Card></Section>
      )}
      <Section>
        <Row className="justify-between">
          <Tabs tabs={TABS} value={tab} onChange={setTab} />
          <Input type="search" className="min-h-11 w-[min(320px,100%)] rounded-[10px]" placeholder="Filter" aria-label="Filter rows" value={filter} onChange={(e) => setFilter(e.target.value)} />
        </Row>
        {tab === 'chances' && <Muted small>Searches where you rank 4 to 20 with real impressions. A better title, more depth or a few internal links can move these onto page one.</Muted>}
        <div className="overflow-x-auto">
          <table>
            <thead><tr><th scope="col">{LABEL[tab]}</th>{th('clicks', 'Clicks')}{th('impressions', 'Impressions')}{th('ctr', 'CTR')}{th('position', 'Position')}</tr></thead>
            <tbody>
              {list.length ? list.slice(0, 200).map((r, i) => (
                <tr key={r.key + i}>
                  <td className="max-w-[440px] [overflow-wrap:anywhere]">{r.key}</td>
                  <td className="num">{fmt(r.clicks)}</td><td className="num">{fmt(r.impressions)}</td><td className="num">{pct(r.ctr)}</td><td className="num">{r.position.toFixed(1)}</td>
                </tr>
              )) : <tr><td colSpan={5} className="text-muted">Nothing here.</td></tr>}
            </tbody>
          </table>
        </div>
      </Section>
    </>
  );
}

export default function SearchConsole() {
  const { demo, server } = useZoomly();
  const [gsc, setGsc] = useStored<GscData | null>('gsc', null);
  const [status, setStatus] = useState<Status>(null);
  const live = !demo && server.gscConfigured;

  // After Google sends the browser back, a failed sign-in leaves a short message cookie.
  useEffect(() => {
    const msg = document.cookie.match(/zoomly_msg=([^;]+)/);
    if (msg) {
      let text = msg[1];
      try { text = decodeURIComponent(text); } catch { /* keep raw */ }
      setStatus({ tone: 'err', text });
      document.cookie = 'zoomly_msg=; Max-Age=0; path=/';
    }
  }, []);

  const onFiles = async (files: File[]) => {
    setStatus({ tone: 'muted', text: 'Reading your file…' });
    try {
      const d = await importFiles(files);
      setGsc(d);
      setStatus({ tone: 'ok', text: `Imported ${fmt(d.queries.length)} queries and ${fmt(d.pages.length)} pages.` });
    } catch (e) { setStatus({ tone: 'err', text: (e as Error).message }); }
  };

  return (
    <>
      <PageHead title="Search Console" lede="See the searches that bring people to your site: clicks, impressions, click rate and average Google position, by query, page, country and device." />
      <Grid cols={2}>
        <Card>
          <h3>Connect with Google</h3>
          {demo ? <Muted small>Signing in with Google works in the full app once it is deployed.</Muted>
            : live ? (server.gscConnected
              ? <Connected onData={setGsc} onStatus={setStatus} />
              : <LinkButton href="api/gsc-auth">Connect Google Search Console</LinkButton>)
              : <Muted small>Live Google sign-in needs a one-time Google setup on the server. Until then, import your export file.</Muted>}
        </Card>
        <Card>
          <h3>Import an export file</h3>
          <Muted small>In Search Console open Performance, choose Export, then Download CSV. Drop the ZIP here.</Muted>
          <FileDrop accept=".zip,.csv" multiple onFiles={onFiles} hint="ZIP or CSV files" />
        </Card>
      </Grid>
      <div className="mt-3.5" aria-live="polite"><StatusLine s={status} /></div>
      {gsc && <GscReport d={gsc} />}
    </>
  );
}
