'use client';
// Your traffic from Google, from the Search Console data already in Zoomly (zoomly:gsc).
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { countryName, trafficSummary, type GscData, type Shared, type GscRow } from '../../core/market';
import { fmt, pct } from '../../core/format';
import { Button, Card, Grid, Input, LinkButton, Stat, Muted } from '../ui';

type Series = Array<{ date: string; clicks: number }>;

/** Clicks by day as columns, sized to its container. */
function ColumnChart({ series }: { series: Series }) {
  const ref = useRef<SVGSVGElement>(null);
  const [W, setW] = useState(640);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth || 640));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  if (!series.length) return null;
  const H = 190, P = { t: 10, b: 24 }, max = Math.max(...series.map((s) => s.clicks), 1), w = W / series.length;
  const ticks = [0, Math.floor((series.length - 1) / 2), series.length - 1].filter((v, i, a) => a.indexOf(v) === i);
  return (
    <svg ref={ref} className="block w-full" style={{ height: H }} viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Clicks from Google search by day">
      {series.map((s, i) => {
        const h = (s.clicks / max) * (H - P.t - P.b);
        return <rect key={s.date + i} x={(i * w + 1).toFixed(1)} y={(H - P.b - h).toFixed(1)} width={Math.max(w - 2, 1).toFixed(1)} height={h.toFixed(1)} rx="2" fill="var(--color-brand)"><title>{`${s.date}: ${s.clicks} clicks`}</title></rect>;
      })}
      {ticks.map((i) => <text key={i} x={(i * w + w / 2).toFixed(1)} y={H - 6} fontSize="12" fill="var(--color-muted)" textAnchor={i === 0 ? 'start' : i === series.length - 1 ? 'end' : 'middle'}>{series[i].date}</text>)}
    </svg>
  );
}

function Bars({ rows, label = (r) => r.key, limit = 8 }: { rows: Shared<GscRow>[]; label?: (r: GscRow) => string; limit?: number }) {
  if (!rows.length) return <Muted small>No rows in this data.</Muted>;
  return (
    <table><tbody>{rows.slice(0, limit).map((r, i) => (
      <tr key={r.key + i}>
        <th scope="row" className="text-[15px] font-normal whitespace-normal text-ink [overflow-wrap:anywhere]">{label(r)}
          <span className="mt-1.5 block h-2.5 min-w-20 overflow-hidden rounded-full bg-soft"><i className="block h-full rounded-full bg-brand" style={{ width: `${(r.share * 100).toFixed(1)}%` }} /></span>
        </th>
        <td className="num">{fmt(r.clicks)}</td><td className="num text-muted">{pct(r.share)}</td>
      </tr>
    ))}</tbody></table>
  );
}

export function YourTraffic({ gsc, words, onWords }: { gsc: GscData | null; words: string[]; onWords: (w: string[]) => void }) {
  const joined = words.join(', ');
  const [draft, setDraft] = useState(joined);
  useEffect(() => setDraft(joined), [joined]);
  if (!gsc) {
    return (
      <Card soft>
        <h3>Add Search Console first</h3>
        <Muted>Your clicks from Google, top pages and countries come from Search Console. It is free.</Muted>
        <LinkButton kind="ghost" href="#search-console">Add Search Console</LinkButton>
      </Card>
    );
  }
  const t = trafficSummary(gsc, words);
  const top = t.countries[0], ch = t.change;
  const stats: Array<[string, string, string]> = [
    ['Clicks from Google', fmt(t.clicks), `${t.days} days`],
    ['Trend', ch === null ? '\u2013' : `${ch >= 0 ? '+' : '\u2212'}${Math.abs(ch * 100).toFixed(0)}%`, 'second half of the period against the first'],
    ['Brand searches', t.brandShare === null ? '\u2013' : pct(t.brandShare), 'of clicks came from searches with your name'],
    ['Top country', top ? countryName(top.key) : '\u2013', top ? `${pct(top.share)} of clicks` : ''],
  ];
  const submit = (e: FormEvent) => {
    e.preventDefault();
    onWords(draft.split(',').map((w) => w.trim()).filter(Boolean).slice(0, 10));
  };
  return (
    <>
      <Grid cols={4}>{stats.map(([l, n, d]) => <Stat key={l} value={n} label={l} sub={d} />)}</Grid>
      <Card className="mt-4"><h3>Clicks by day</h3><ColumnChart series={t.series} /></Card>
      <Grid cols={3} className="mt-4">
        <Card><h3>Top pages</h3><Bars rows={t.pages} label={(r) => r.key.replace(/^https?:\/\/[^/]+/, '') || '/'} /></Card>
        <Card><h3>Countries</h3><Bars rows={t.countries} label={(r) => countryName(r.key)} /></Card>
        <Card><h3>Devices</h3><Bars rows={t.devices} label={(r) => r.key.charAt(0) + r.key.slice(1).toLowerCase()} /></Card>
      </Grid>
      <form onSubmit={submit} className="mt-3.5 flex flex-wrap items-center gap-2.5">
        <label htmlFor="brandWords" className="text-sm font-semibold">Your brand words</label>
        <Input id="brandWords" className="w-auto flex-[1_1_240px]" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="your brand, yourbrand" />
        <Button type="submit" kind="ghost" small>Update</Button>
      </form>
      <p className="text-sm text-muted">{gsc.site || 'Imported file'} · {gsc.range?.startDate || ''} to {gsc.range?.endDate || ''}. Search Console counts Google search only, not other visits.</p>
    </>
  );
}
