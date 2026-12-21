'use client';
import type { PerfSummary } from '../../core/local';
import { fmt } from '../../core/format';
import { Grid, Stat } from '../ui';

export function PerfResult({ p }: { p: PerfSummary }) {
  return (
    <>
      <Grid cols={4} className="mt-4">
        {p.metrics.slice(0, 8).map((m) => <Stat key={m.name} value={fmt(m.total)} label={m.name} />)}
      </Grid>
      <p className="text-sm text-muted">{p.days.length ? `${p.days.length} days` : `${p.rows} rows`} in the file.</p>
    </>
  );
}
