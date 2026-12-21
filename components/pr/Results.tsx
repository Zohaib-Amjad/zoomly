'use client';
// Results of the latest mentions check: share of voice, latest articles, top outlets and outlets to pitch.
import { fmt, pct, safeUrl, when } from '../../core/format';
import { prSummary, type Mention, type PrRun } from '../../core/pr';
import { Bar, Button, Card, Chip, Grid, Muted, Notice, Stat, TableWrap, cx } from '../ui';

const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : '\u2013');

function ArticleLink({ a }: { a: Mention }) {
  const href = safeUrl(a.url);
  return href ? <a href={href} target="_blank" rel="noopener noreferrer nofollow">{a.title}</a> : <>{a.title}</>;
}

export default function Results({ run, onPitch }: { run: PrRun | undefined; onPitch: (outlet: string) => void }) {
  if (!run) return <Muted>No check yet. Add your brand above to find news and blog mentions.</Muted>;
  const s = prSummary(run.names, { days: run.days, now: Date.parse(run.at) });
  const fresh = new Set(run.fresh || []);
  const errs = run.names.filter((n) => n.errors?.length);
  const via = [...new Set(run.names.flatMap((n) => n.mentions.map((a) => a.via)))].join(' and ') || 'no source answered';
  return (
    <>
      <Muted small>{when(run.at)} · last {run.days} days · {via}</Muted>
      {errs.length > 0 && <Notice tone="warn">{errs.map((n) => <span key={n.name} className="block">{n.name}: {n.errors.join(', ')}</span>)}</Notice>}
      <Grid cols={2}>
        <Stat value={fmt(s.count)} label={`Mentions of ${run.names[0]?.name ?? ''}`} sub={fresh.size ? `${fresh.size} new since your last check` : 'Nothing new since your last check'} />
        <Card>
          <h3>Share of voice</h3>
          <table>
            <thead className="sr-only"><tr><th scope="col">Name</th><th scope="col">Share bar</th><th scope="col">Share</th><th scope="col">Mentions</th></tr></thead>
            <tbody>
              {s.share.map((r, i) => (
                <tr key={r.name + i} className={cx(i === 0 && '[&>td]:font-semibold')}>
                  <td className="whitespace-nowrap">{r.name}</td>
                  <td className="w-full"><Bar value={r.share} className="mt-0!" /></td>
                  <td className="num">{pct(r.share)}</td>
                  <td className="num text-muted">{r.count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </Grid>
      <div className="mt-8">
        <h3>Latest mentions</h3>
        {s.latest.length ? (
          <TableWrap>
            <table>
              <thead><tr><th scope="col">Article</th><th scope="col">Outlet</th><th scope="col" className="num">Date</th></tr></thead>
              <tbody>
                {s.latest.map((a) => (
                  <tr key={a.url}>
                    <td className="max-w-[520px]"><ArticleLink a={a} />{fresh.has(a.url) && <> <Chip>New</Chip></>}</td>
                    <td>{a.source || a.domain}</td>
                    <td className="num whitespace-nowrap">{day(a.date)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        ) : <Muted small>No articles named your brand in this period.</Muted>}
      </div>
      {s.outlets.length > 0 && (
        <div className="mt-8">
          <h3>Outlets that cover you most</h3>
          <div className="mt-3 flex flex-wrap gap-2">{s.outlets.map((o) => <Chip key={o.name}>{o.name} {'\u00b7'} {o.n}</Chip>)}</div>
        </div>
      )}
      {s.targets.length > 0 && (
        <div className="mt-8">
          <h3>Outlets to pitch</h3>
          <p className="mt-0 text-sm text-muted">They wrote about a competitor in this period but not about you.</p>
          <TableWrap>
            <table>
              <thead><tr><th scope="col">Outlet</th><th scope="col">Wrote about</th><th scope="col">Example</th><th scope="col"><span className="sr-only">Add contact</span></th></tr></thead>
              <tbody>
                {s.targets.map((t) => (
                  <tr key={t.outlet + t.domain}>
                    <td>{t.outlet}</td>
                    <td>{t.about.join(', ')}</td>
                    <td className="max-w-[380px]"><ArticleLink a={t.example} /></td>
                    <td><Button kind="ghost" small onClick={() => onPitch(t.outlet)}>Add contact</Button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        </div>
      )}
    </>
  );
}
