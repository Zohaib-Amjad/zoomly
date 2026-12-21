'use client';
// You and your competitors: popularity rank, size, tools, and visit numbers the user typed in.
import { shareOfTraffic, type MarketRun, type Rank } from '../../core/market';
import { fmt, pct, when } from '../../core/format';
import { Card, Tag, cx } from '../ui';

const PLATFORM = ['Website platform', 'Online store'];
const TRACKING = ['Analytics', 'Advertising'];

function RankCell({ r }: { r: Rank | undefined }) {
  if (!r) return <td className="num text-muted">{'\u2013'}</td>;
  if (r.error) return <td className="num text-sm text-muted">{r.error}</td>;
  if (r.rank === null || r.rank === undefined) return <td className="num text-muted">Not in top 1M</td>;
  const d = r.before ? r.before.rank - r.rank : null;
  return (
    <td className="num"><b>#{fmt(r.rank)}</b>
      {d ? <div className={cx('text-sm font-semibold', d > 0 ? 'text-brand' : 'text-err')}>{d > 0 ? 'up' : 'down'} {fmt(Math.abs(d))}</div> : null}
    </td>
  );
}

export function MarketTable({ run, visits, onVisits }: { run: MarketRun; visits: Record<string, number>; onVisits: (host: string, value: string) => void }) {
  const me = run.sites[0]?.host;
  const tech = (s: MarketRun['sites'][number], cats: string[]) => {
    const list = (s.scan.ok ? s.scan.tech : []).filter((t) => cats.includes(t.category)).map((t) => t.name).join(', ');
    return list || <span className="text-muted">{'\u2013'}</span>;
  };
  const share = shareOfTraffic(run.sites.map((s) => ({ host: s.host, visits: Number(visits[s.host]) })));
  const ads = run.sites.filter((s) => s.scan.ok && s.scan.tech.some((t) => t.category === 'Advertising'));
  return (
    <>
      <Card className="mt-4 overflow-x-auto">
        <table>
          <thead><tr>
            <th scope="col">Website</th><th scope="col" className="num">Popularity rank</th><th scope="col" className="num">Pages in sitemap</th>
            <th scope="col">Built with</th><th scope="col">Tracking and ads</th><th scope="col" className="num">Monthly visits</th>
          </tr></thead>
          <tbody>{run.sites.map((s, i) => (
            <tr key={s.host} className={i === 0 ? 'font-semibold' : undefined}>
              <th scope="row" className={cx('min-w-[180px] text-[15px] whitespace-normal text-ink [overflow-wrap:anywhere]', i === 0 ? 'font-semibold' : 'font-normal')}>
                {s.host}{i === 0 && <> <Tag live>You</Tag></>}
                {s.scan.ok
                  ? <div className="text-sm font-normal text-muted">{s.scan.title}</div>
                  : <div className="text-sm font-normal text-err">{s.scan.error || 'Could not open the site'}</div>}
              </th>
              <RankCell r={s.rank} />
              <td className="num">{s.scan.ok ? (s.scan.sitemap.found ? fmt(s.scan.sitemap.pages) + (s.scan.sitemap.more ? '+' : '') : <span className="text-muted">No sitemap</span>) : '\u2013'}</td>
              <td className="font-normal">{tech(s, PLATFORM)}</td>
              <td className="font-normal">{tech(s, TRACKING)}</td>
              <td className="num">
                <input key={run.at + s.host} type="number" min="0" step="1" inputMode="numeric" aria-label={`Monthly visits for ${s.host}`}
                  defaultValue={visits[s.host] ?? ''} onBlur={(e) => onVisits(s.host, e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); onVisits(s.host, e.currentTarget.value); } }}
                  className="min-h-10 w-[130px] rounded-xl border-[1.5px] border-line bg-white px-3 py-1.5 text-right" />
              </td>
            </tr>
          ))}</tbody>
        </table>
        <p className="text-sm text-muted">Popularity rank is the site&rsquo;s place in the free Tranco list of the world&rsquo;s top 1 million sites (lower is bigger), with the change over the last 4 weeks. Monthly visits is optional: type in numbers from any free traffic checker, such as the free Similarweb page for each site, to see the share below.</p>
      </Card>

      {share.length > 1 && (
        <Card className="mt-4">
          <h3>Share of traffic</h3>
          <table><tbody>{share.map((s) => (
            <tr key={s.host} className={s.host === me ? 'font-semibold' : undefined}>
              <th scope="row" className={cx('text-[15px] text-ink', s.host === me ? 'font-semibold' : 'font-normal')}>{s.host}
                <span className="mt-1.5 block h-2.5 min-w-20 overflow-hidden rounded-full bg-soft"><i className={cx('block h-full rounded-full', s.host === me ? 'bg-brand' : 'bg-muted')} style={{ width: `${(s.share * 100).toFixed(1)}%` }} /></span>
              </th>
              <td className="num">{fmt(s.visits)}</td><td className="num">{pct(s.share)}</td>
            </tr>
          ))}</tbody></table>
          <p className="text-sm text-muted">From the visit numbers you typed in.</p>
        </Card>
      )}

      {ads.length > 0 && <p className="text-sm">{ads.map((s) => s.host).join(', ')} {ads.length === 1 ? 'has' : 'have'} ad tracking on the home page, a sign {ads.length === 1 ? 'it runs' : 'they run'} paid ads.</p>}
      <p className="text-sm text-muted">Checked {when(run.at)}.</p>
    </>
  );
}
