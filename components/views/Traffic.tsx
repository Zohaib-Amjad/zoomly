'use client';
// Traffic & Market screen. Free sources only:
// - your own traffic from Search Console (already in Zoomly),
// - competitor popularity rank from the free Tranco list and a scan of each home page (server),
// - monthly visit numbers you type in from any free traffic checker.
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { cleanHost, validHost, type GscData, type MarketRun } from '../../core/market';
import { api, useZoomly } from '../../client/context';
import { useStored } from '../../client/store';
import { Button, Card, Field, Grid, Input, Notice, PageHead, Progress, Row, Section, TextArea } from '../ui';
import { YourTraffic } from '../traffic/YourTraffic';
import { MarketTable } from '../traffic/MarketTable';

type MarketSetup = { me: string; rivals: string[] };
type AiSetupLike = { brand?: { name?: string } } | null;
// Stable fallbacks so useStored returns the same object while nothing is saved.
const NO_RUNS: MarketRun[] = [];
const NO_VISITS: Record<string, number> = {};

const siteHost = (site: string | undefined) => cleanHost(site || '').replace(/^sc-domain:/, '');

export default function Traffic() {
  const { demo } = useZoomly();
  const [gsc] = useStored<GscData | null>('gsc', null);
  const [savedWords, setWords] = useStored<string[] | null>('brandWords', null);
  const [aiSetup] = useStored<AiSetupLike>('aiSetup', null);
  const [runs, setRuns] = useStored<MarketRun[]>('marketRuns', NO_RUNS);
  const [visits, setVisits] = useStored<Record<string, number>>('marketVisits', NO_VISITS);
  const [savedSetup, setSetup] = useStored<MarketSetup | null>('marketSetup', null);

  const words = savedWords || [aiSetup?.brand?.name || siteHost(gsc?.site).split('.')[0]].filter(Boolean);
  const setup = savedSetup || { me: siteHost(gsc?.site), rivals: [] };

  const [me, setMe] = useState(setup.me);
  const [rivalText, setRivalText] = useState(setup.rivals.join('\n'));
  const [current, setCurrent] = useState<MarketRun | null>(null);
  // number of websites being checked, 0 when idle
  const [busy, setBusy] = useState(0);
  const [error, setError] = useState('');
  const outRef = useRef<HTMLDivElement>(null);
  const live = useRef(true);
  const scroll = useRef(false);
  useEffect(() => () => { live.current = false; }, []);
  useEffect(() => { if (scroll.current) { outRef.current?.scrollIntoView({ block: 'start' }); scroll.current = false; } });

  const run = current || runs[0] || null;

  const onVisits = (host: string, value: string) => {
    const n = Math.round(Number(value));
    setVisits((prev) => {
      const v = { ...prev };
      if (value === '' || !(n > 0)) delete v[host]; else v[host] = n;
      return v;
    });
  };

  const compare = async (e: FormEvent) => {
    e.preventDefault();
    if (busy || demo) return;
    const mine = cleanHost(me);
    const rivals = [...new Set(rivalText.split('\n').map(cleanHost).filter(Boolean))].filter((h) => h !== mine).slice(0, 5);
    const bad = [mine, ...rivals].filter((h) => !validHost(h));
    if (bad.length) { setError(`These don\u2019t look like website addresses: ${bad.join(', ') || 'your website'}`); return; }
    setSetup({ me: mine, rivals });
    setError('');
    setBusy(rivals.length + 1);
    try {
      const d = await api<MarketRun>('market', { json: { sites: [mine, ...rivals] } });
      setRuns((prev) => [d, ...prev].slice(0, 8));
      if (live.current) { setCurrent(d); scroll.current = true; }
    } catch (err) {
      if (live.current) setError((err as Error).message || 'Comparison failed');
    } finally {
      if (live.current) setBusy(0);
    }
  };

  return (
    <>
      <PageHead title="Traffic & Market" lede="See where your Google traffic comes from, and size up competitors with free public signals: how popular each site is, how big it is, and which tools and ad trackers it runs." />

      <Section title="Your traffic from Google" className="mt-0">
        <YourTraffic gsc={gsc} words={words} onWords={setWords} />
      </Section>

      <Section title="You and your competitors">
        {demo && <Notice>This preview has no server, so it can&rsquo;t look up other websites. Competitor checks run in the deployed app.</Notice>}
        <form onSubmit={compare}>
          <Card>
            <Grid>
              <Field label="Your website">{(id) => <Input id={id} required placeholder="yourwebsite.com" value={me} onChange={(e) => setMe(e.target.value)} />}</Field>
              <Field label="Competitors" hint="one website per line, up to 5">{(id) => <TextArea id={id} className="min-h-24" placeholder={'competitor-one.com\ncompetitor-two.com'} value={rivalText} onChange={(e) => setRivalText(e.target.value)} />}</Field>
            </Grid>
            <Row className="mt-3.5">
              <Button type="submit" disabled={busy > 0 || demo} title={demo ? 'Works in the full app' : undefined}>Compare</Button>
              <span className="text-sm text-muted">Free: no account or key needed. Takes about 10 seconds.</span>
            </Row>
          </Card>
        </form>
        <div className="mt-4" aria-live="polite">
          {error && <Notice tone="err">{error}</Notice>}
          {busy > 0 && <><p className="mb-1 text-sm">Checking {busy} websites…</p><Progress value={0.6} label="Checking websites" /></>}
        </div>
        <div ref={outRef}>{run && <MarketTable run={run} visits={visits} onVisits={onVisits} />}</div>
      </Section>
    </>
  );
}
