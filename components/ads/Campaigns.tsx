'use client';
// Results from the person's own Google Ads or Meta Ads Manager campaign report.
import { fmt, pct } from '../../core/format';
import { campaignSummary, type Campaign } from '../../core/ads';
import { Chip, Grid, Muted, Notice, Stat, TableWrap } from '../ui';
import { money } from './money';

const DASH = '\u2013';

export default function Campaigns({ list }: { list: Campaign[] | null }) {
  if (!list?.length) return null;
  const s = campaignSummary(list), c = s.currency;
  return (
    <>
      <Grid cols={4} className="mt-3.5">
        <Stat value={money(s.cost, c)} label="Spent" />
        <Stat value={s.conversions != null ? fmt(s.conversions) : DASH} label="Conversions" />
        <Stat value={s.cpa != null ? money(s.cpa, c) : DASH} label="Cost per conversion" />
        <Stat value={s.roas != null ? s.roas.toFixed(2) + 'x' : DASH} label="Return on ad spend" />
      </Grid>
      {s.wasted > 0 && <Notice tone="warn" className="mt-4">{money(s.wasted, c)} went to campaigns with no conversions in this report.</Notice>}
      <div className={s.wasted > 0 ? '' : 'mt-4'}><TableWrap>
        <table>
          <thead><tr><th scope="col">Campaign</th><th scope="col" className="num">Spent</th><th scope="col" className="num">Clicks</th><th scope="col" className="num">Click rate</th><th scope="col" className="num">Cost per click</th><th scope="col" className="num">Conversions</th><th scope="col" className="num">Cost per conversion</th><th scope="col" className="num">ROAS</th><th scope="col"><span className="sr-only">Flag</span></th></tr></thead>
          <tbody>
            {s.rows.map((r, i) => (
              <tr key={r.campaign + i}>
                <td className="whitespace-nowrap">{r.campaign}</td>
                <td className="num">{money(r.cost, '')}</td>
                <td className="num">{r.clicks != null ? fmt(r.clicks) : DASH}</td>
                <td className="num">{r.ctr != null ? pct(r.ctr) : DASH}</td>
                <td className="num">{r.cpc != null ? money(r.cpc, '') : DASH}</td>
                <td className="num">{r.conversions != null ? fmt(r.conversions) : DASH}</td>
                <td className="num">{r.cpa != null ? money(r.cpa, '') : DASH}</td>
                <td className="num">{r.roas != null ? r.roas.toFixed(2) + 'x' : DASH}</td>
                <td>{r.flag && <Chip bad>{r.flag}</Chip>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </TableWrap></div>
      <Muted small>{c ? `Amounts in ${c}. ` : ''}{list.length} campaigns from your file.</Muted>
    </>
  );
}
