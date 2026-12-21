'use client';
// Checks a Google responsive search ad against Google's text limits.
import { AD_LIMITS, checkGoogleAd } from '../../core/ads';
import { Card, Grid } from '../ui';
import CheckList from '../social/CheckList';

export type AdCopy = { headlines: string; descriptions: string; keyword: string };
const lines = (s: string) => s.split('\n').map((x) => x.trim()).filter(Boolean);

function Lines({ title, list, max }: { title: string; list: string[]; max: number }) {
  return (
    <Card>
      <h3>{title}</h3>
      <ol className="mt-3 mb-4 pl-[22px]">
        {list.map((s, i) => <li key={i} className="mb-2"><span>{s}</span> <span className={[...s].length > max ? 'text-sm text-err' : 'text-sm text-muted'}>{[...s].length}/{max}</span></li>)}
      </ol>
    </Card>
  );
}

export default function AdCheck({ copy }: { copy: AdCopy }) {
  const hs = lines(copy.headlines), ds = lines(copy.descriptions);
  if (!hs.length && !ds.length) return null;
  const r = checkGoogleAd({ headlines: hs, descriptions: ds, keyword: copy.keyword });
  const L = AD_LIMITS.google;
  return (
    <>
      <CheckList checks={r} className="mt-3" />
      <Grid cols={2} className="mt-3"><Lines title="Headlines" list={hs} max={L.headline} /><Lines title="Descriptions" list={ds} max={L.description} /></Grid>
    </>
  );
}
