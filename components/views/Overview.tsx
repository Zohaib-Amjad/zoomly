'use client';
import { useStored } from '../../client/store';
import { summarize, type AiResult, type Entity } from '../../core/ai';
import type { Report } from '../../core/analyze';
import type { MarketRun } from '../../core/market';
import { fmt, host, pct, when } from '../../core/format';
import { Band, Card, Gauge, Grid, LinkButton, Muted, Row, Section, Stat } from '../ui';
import { GscSource, GscStats } from '../seo/GscStats';
import { IssueList } from '../seo/IssueList';
import type { GscData } from '../seo/gsc';

/** One AI Visibility run as saved under `aiRuns` by the AI Visibility screen. */
type AiRun = { at: string; brand: Entity & { name: string }; competitors: Entity[]; results: AiResult[] };

function Empty({ title, text, href, action }: { title: string; text: string; href: string; action: string }) {
  return (
    <Card soft>
      <h3>{title}</h3>
      <Muted>{text}</Muted>
      <LinkButton kind="ghost" href={href}>{action}</LinkButton>
    </Card>
  );
}

function Head({ r, history }: { r: Report | null; history: Report[] }) {
  if (!r) {
    return (
      <Band aside={<Gauge score={null} size={170} onDark />}>
        <h1>See what is holding your site back</h1>
        <p className="mt-0 mb-4">Run a free site audit to get a health score and a list of fixes, then add Search Console to see what people search to find you.</p>
        <Row><LinkButton kind="light" href="#site-audit">Run your first audit</LinkButton></Row>
      </Band>
    );
  }
  const prev = history.filter((h) => host(h.start) === host(r.start) && h.at < r.at)[0];
  const delta = prev ? r.health - prev.health : null;
  return (
    <Band aside={<Gauge score={r.health} size={170} onDark />}>
      <h1>{host(r.start)} scores {r.health} out of 100</h1>
      <p className="mt-0 mb-4">
        {fmt(r.counts.error)} errors, {fmt(r.counts.warning)} warnings and {fmt(r.counts.notice)} notices across {fmt(r.pagesCrawled)} pages, checked {when(r.at)}
        {delta !== null ? `. That is ${delta >= 0 ? 'up' : 'down'} ${Math.abs(delta)} since the last audit` : ''}.
      </p>
      <Row><LinkButton kind="light" href="#site-audit">See what to fix</LinkButton></Row>
    </Band>
  );
}

function AiCard({ run }: { run: AiRun | null }) {
  const sm = run ? summarize(run.results || [], run.brand, run.competitors || []) : null;
  if (!run || !sm) return <Empty title="No AI checks yet" text="See whether ChatGPT, Gemini, Claude and Perplexity name your brand when customers ask." href="#ai-visibility" action="Check AI visibility" />;
  const items: Array<[string, string]> = [
    ['Visibility', pct(sm.visibility)], ['Share of voice', pct(sm.shareOfVoice)],
    ['Avg. position', sm.avgPosition ? '#' + sm.avgPosition.toFixed(1) : '\u2013'], ['Website cited', pct(sm.citedRate)],
  ];
  return (
    <>
      <Grid cols={4}>{items.map(([l, n]) => <Stat key={l} value={n} label={l} />)}</Grid>
      <Muted small>{run.brand.name} · {sm.runs} AI answers · {when(run.at)}</Muted>
    </>
  );
}

function MarketCard({ run }: { run: MarketRun | null }) {
  if (!run) return <Empty title="No competitor check yet" text="Compare your site with competitors using free public signals." href="#traffic" action="Compare competitors" />;
  const rankOf = (x: MarketRun['sites'][number]) => (x.rank?.rank ? '#' + fmt(x.rank.rank) : '\u2013');
  const builtWith = (x: MarketRun['sites'][number]) =>
    (x.scan && 'tech' in x.scan ? x.scan.tech || [] : []).filter((t) => /platform|store/i.test(t.category)).map((t) => t.name).join(', ') || '\u2013';
  return (
    <>
      <Card className="overflow-x-auto">
        <table>
          <thead><tr><th scope="col">Website</th><th scope="col" className="num">Popularity rank</th><th scope="col">Built with</th></tr></thead>
          <tbody>
            {run.sites.map((x, i) => (
              <tr key={x.host + i} className={i ? undefined : 'font-semibold'}>
                <td>{x.host}</td><td className="num">{rankOf(x)}</td><td>{builtWith(x)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      <Muted small>{when(run.at)}</Muted>
    </>
  );
}

export default function Overview() {
  const [r] = useStored<Report | null>('lastReport', null);
  const [history] = useStored<Report[]>('history', []);
  const [g] = useStored<GscData | null>('gsc', null);
  const [aiRuns] = useStored<AiRun[]>('aiRuns', []);
  const [marketRuns] = useStored<MarketRun[]>('marketRuns', []);

  return (
    <>
      <Head r={r} history={history} />
      {r && (
        <Section title="Top issues" className="mt-0">
          <IssueList issues={r.issues.slice(0, 4)} showPages={false}
            empty={<ul className="m-0 list-none rounded-2xl border border-line p-4 text-[15px] text-muted"><li>No issues found.</li></ul>} />
        </Section>
      )}
      <Section title="Search performance">
        {g ? <><GscStats d={g} /><GscSource d={g} /></>
          : <Empty title="Search Console not added yet" text="Bring in your clicks, impressions and top searches from Google." href="#search-console" action="Add Search Console" />}
      </Section>
      <Section title="AI visibility"><AiCard run={aiRuns[0] || null} /></Section>
      <Section title="You and your competitors"><MarketCard run={marketRuns[0] || null} /></Section>
    </>
  );
}
