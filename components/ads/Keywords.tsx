'use client';
// Keyword Planner ideas ranked for paid search, plus Search Console searches where ads could cover a low ranking.
import { fmt } from '../../core/format';
import { keywordPicks, paidGaps, type Advice, type GscData, type Keyword } from '../../core/ads';
import { Chip, Muted, TableWrap } from '../ui';

const ADVICE: Record<Advice, [string, 'ok' | 'muted' | 'bad']> = { test: ['Worth testing', 'ok'], organic: ['You already rank top 3', 'muted'], skip: ['Skip for now', 'bad'] };
const DASH = '\u2013';

export default function Keywords({ keywords, gsc }: { keywords: Keyword[] | null; gsc: GscData }) {
  const gaps = paidGaps(gsc);
  const picks = keywords?.length ? keywordPicks(keywords, { gsc }) : [];
  return (
    <>
      {picks.length > 0 && keywords && (
        <>
          <div className="mt-3.5"><TableWrap>
            <table>
              <thead><tr><th scope="col">Keyword</th><th scope="col" className="num">Monthly searches</th><th scope="col">Competition</th><th scope="col" className="num">Top of page bid</th><th scope="col" className="num">Your Google position</th><th scope="col">Advice</th></tr></thead>
              <tbody>
                {picks.slice(0, 200).map((k, i) => {
                  const [label, tone] = ADVICE[k.advice];
                  return (
                    <tr key={k.keyword + i}>
                      <td>{k.keyword}</td>
                      <td className="num">{k.volume != null ? fmt(k.volume) : DASH}</td>
                      <td>{k.competition || DASH}</td>
                      <td className="num whitespace-nowrap">{k.bidLow != null || k.bidHigh != null ? `${k.currency || ''} ${k.bidLow != null ? k.bidLow.toFixed(2) : '?'} to ${k.bidHigh != null ? k.bidHigh.toFixed(2) : '?'}` : DASH}</td>
                      <td className="num">{k.organic ? k.organic.position.toFixed(1) : DASH}</td>
                      <td><Chip bad={tone === 'bad'} className={tone === 'muted' ? 'bg-soft! text-muted!' : undefined}>{label}</Chip></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </TableWrap></div>
          <Muted small>{fmt(keywords.length)} keywords. Sorted by searches per unit of bid. Your Google position comes from Search Console when you have added it.</Muted>
        </>
      )}
      {gaps.length > 0 ? (
        <div className="mt-8">
          <h3>Searches to cover with ads while your page climbs</h3>
          <p className="mt-0 text-sm text-muted">From your Search Console: people search these and see your site, but you rank below page one.</p>
          <TableWrap>
            <table>
              <thead><tr><th scope="col">Search</th><th scope="col" className="num">Impressions</th><th scope="col" className="num">Your position</th></tr></thead>
              <tbody>{gaps.map((q) => <tr key={q.key}><td>{q.key}</td><td className="num">{fmt(q.impressions)}</td><td className="num">{q.position.toFixed(1)}</td></tr>)}</tbody>
            </table>
          </TableWrap>
        </div>
      ) : !gsc && <Muted small>Add Search Console to see searches where ads could cover you while your page ranks low.</Muted>}
    </>
  );
}
