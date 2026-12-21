'use client';
// "What works": totals, per network, best day and time, top posts. All from the person's own export files.
import { fmt, pct, safeUrl } from '../../core/format';
import { rateOf, socialSummary, type Post } from '../../core/social';
import { Card, Grid, Muted, Stat, TableWrap } from '../ui';
import RateBars from './RateBars';

const DASH = '\u2013';
const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : DASH);

export default function Summary({ posts, range }: { posts: Post[]; range: number }) {
  if (!posts.length) return <Muted>No posts yet. Add an export file above to see what works.</Muted>;
  const s = socialSummary(posts, { days: range });
  if (!s.posts) return <Muted>No posts in the last {range} days of your files.</Muted>;
  return (
    <>
      <Grid cols={4}>
        <Stat value={fmt(s.posts)} label="Posts" sub={`${day(s.from)} to ${day(s.to)}`} />
        <Stat value={s.impressions != null ? fmt(s.impressions) : DASH} label="Impressions or reach" />
        <Stat value={s.engagements != null ? fmt(s.engagements) : DASH} label="Engagements" sub="likes, comments, shares, saves, clicks" />
        <Stat value={s.rate != null ? pct(s.rate) : DASH} label="Engagement rate" sub={`${s.perWeek.toFixed(1)} posts a week`} />
      </Grid>
      <div className="mt-8">
        <TableWrap>
          <table>
            <thead><tr><th scope="col">Network</th><th scope="col" className="num">Posts</th><th scope="col" className="num">Impressions or reach</th><th scope="col" className="num">Engagements</th><th scope="col" className="num">Rate</th></tr></thead>
            <tbody>
              {s.platforms.map((p) => (
                <tr key={p.name}>
                  <td>{p.name}</td><td className="num">{fmt(p.posts)}</td>
                  <td className="num">{p.impressions != null ? fmt(p.impressions) : DASH}</td>
                  <td className="num">{p.engagements != null ? fmt(p.engagements) : DASH}</td>
                  <td className="num">{p.rate != null ? pct(p.rate) : DASH}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
      </div>
      {s.byDay.length ? (
        <Grid cols={2} className="mt-8">
          <Card>
            <h3>Best day to post</h3>
            <p className="mt-0 text-sm text-muted">{s.bestDay ? `${s.bestDay.label} gets the highest engagement rate, ${pct(s.bestDay.rate)} on average.` : 'Needs at least 2 posts on the same day of the week.'} Times are in this device{'\u2019'}s time zone.</p>
            <RateBars groups={s.byDay} best={s.bestDay} label="Engagement rate by day of the week" />
          </Card>
          <Card>
            <h3>Best time to post</h3>
            <p className="mt-0 text-sm text-muted">{s.bestHour ? `${s.bestHour.label} does best, ${pct(s.bestHour.rate)} on average.` : 'Needs at least 2 posts in the same 3-hour slot.'}</p>
            <RateBars groups={s.byHour} best={s.bestHour} label="Engagement rate by time of day" />
          </Card>
        </Grid>
      ) : <Muted small className="mt-8">Best day and time need impressions or reach in the file.</Muted>}
      <div className="mt-8">
        <h3>Top posts</h3>
        <TableWrap>
          <table>
            <thead><tr><th scope="col">Post</th><th scope="col">Network</th><th scope="col" className="num">Date</th><th scope="col" className="num">Engagements</th><th scope="col" className="num">Rate</th></tr></thead>
            <tbody>
              {s.top.length ? s.top.map((p, i) => {
                const href = /^https:\/\//.test(p.link) ? safeUrl(p.link) : '';
                const r = rateOf(p);
                return (
                  <tr key={p.platform + p.date + i}>
                    <td className="max-w-[420px] [overflow-wrap:anywhere]">{href ? <a href={href} target="_blank" rel="noopener noreferrer">{p.text.slice(0, 120) || 'Open post'}</a> : p.text.slice(0, 120) || '(no text)'}</td>
                    <td>{p.platform}</td>
                    <td className="num">{day(p.date)}</td>
                    <td className="num">{fmt(p.engagements)}</td>
                    <td className="num">{r != null ? pct(r) : DASH}</td>
                  </tr>
                );
              }) : <tr><td colSpan={5} className="text-muted">No engagement numbers in the file.</td></tr>}
            </tbody>
          </table>
        </TableWrap>
      </div>
    </>
  );
}
