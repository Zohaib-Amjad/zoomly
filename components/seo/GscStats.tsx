'use client';
import { fmt, pct } from '../../core/format';
import { Grid, Muted, Stat } from '../ui';
import { gscTotals, type GscData } from './gsc';

/** Where the numbers came from: property, date range and live or imported. */
export function GscSource({ d }: { d: GscData }) {
  return <Muted small>{d.site || 'Imported file'} · {d.range?.startDate || ''} to {d.range?.endDate || ''} · {d.source === 'import' ? 'from your exported file' : 'live from Google'}</Muted>;
}

/** Clicks, impressions, CTR and position totals. `long` uses the Search Console screen's labels. */
export function GscStats({ d, long = false }: { d: GscData; long?: boolean }) {
  const t = gscTotals(d);
  const items: Array<[string, string]> = [
    ['Clicks', fmt(t.clicks)], ['Impressions', fmt(t.impressions)],
    [long ? 'Average CTR' : 'CTR', pct(t.ctr)], [long ? 'Average position' : 'Avg. position', t.position.toFixed(1)],
  ];
  return <Grid cols={4}>{items.map(([l, n]) => <Stat key={l} value={n} label={l} tone={long ? 'ok' : 'ink'} />)}</Grid>;
}
