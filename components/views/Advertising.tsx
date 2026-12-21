'use client';
// Advertising screen: keyword ideas from Keyword Planner, results from your own campaign reports,
// which competitors advertise (with links to the public ad libraries), ad text checks and tagged links.
import { useRef, useState, type FormEvent } from 'react';
import { useStored } from '../../client/store';
import { decodeFile, readCampaigns, readKeywordPlanner, utmLink, type Campaign, type GscData, type Keyword } from '../../core/ads';
import { Button, Card, Field, FileDrop, Grid, Input, Muted, Notice, PageHead, Row, Section, TextArea } from '../ui';
import AdCheck, { type AdCopy } from '../ads/AdCheck';
import Campaigns from '../ads/Campaigns';
import Keywords from '../ads/Keywords';
import Rivals, { type MarketRun } from '../ads/Rivals';

type Utm = { url: string; source: string; medium: string; campaign: string; content: string };
const NO_RIVALS: string[] = [];
const NO_RUNS: MarketRun[] = [];
const UTM0: Utm = { url: '', source: 'google', medium: 'cpc', campaign: '', content: '' };
const COPY0: AdCopy = { headlines: '', descriptions: '', keyword: '' };
type Status = { ok: boolean; text: string } | null;

function Drop({ title, onFile, status }: { title: string; onFile: (f: File) => void; status: Status }) {
  return (
    <>
      <FileDrop accept=".csv,.tsv,text/csv" onFiles={(f) => onFile(f[0])} title={title} hint="Read in your browser and kept on this device" />
      {status && (status.ok ? <Muted small>{status.text}</Muted> : <Notice tone="err" className="mt-3 mb-0">{status.text}</Notice>)}
    </>
  );
}

/** Reads one uploaded report file and saves what it found, or reports why it couldn't. */
async function readFile<T>(f: File, read: (text: string) => { error?: string } & T): Promise<{ ok: true; data: T } | { ok: false; error: string }> {
  if (f.size > 20e6) return { ok: false, error: 'That file is larger than 20 MB.' };
  const r = read(decodeFile(await f.arrayBuffer()));
  if (r.error) return { ok: false, error: r.error };
  return { ok: true, data: r };
}

function UtmForm() {
  const [u, setU] = useStored<Utm>('adUtm', UTM0);
  const [copied, setCopied] = useState('');
  const url = u.url.trim();
  const link = url && u.campaign ? utmLink(url, u) : '';
  const msg = link || (url && !u.campaign ? 'Add a campaign name.' : url ? 'Enter a full web address.' : 'Enter a page address and a campaign name.');
  const set = (k: keyof Utm) => (e: { target: { value: string } }) => setU({ ...u, [k]: e.target.value });
  return (
    <Card>
      <Grid cols={3}>
        <Field label="Page address">{(id) => <Input id={id} value={u.url} onChange={set('url')} placeholder="yourwebsite.com/offer" />}</Field>
        <Field label="Source">{(id) => <Input id={id} value={u.source} onChange={set('source')} />}</Field>
        <Field label="Medium">{(id) => <Input id={id} value={u.medium} onChange={set('medium')} />}</Field>
        <Field label="Campaign">{(id) => <Input id={id} value={u.campaign} onChange={set('campaign')} placeholder="winter_sale" />}</Field>
        <Field label="Ad or version" hint="optional">{(id) => <Input id={id} value={u.content} onChange={set('content')} />}</Field>
      </Grid>
      <Muted small>Tagged links let Google Analytics show which ad brought each visit.</Muted>
      <Row>
        <code className="flex-[1_1_300px] break-all" aria-live="polite">{msg}</code>
        <Button kind="ghost" small onClick={async () => {
          if (!link) return;
          try { await navigator.clipboard.writeText(link); setCopied('Copied'); } catch { setCopied('Copy blocked'); }
        }}>{copied || 'Copy'}</Button>
      </Row>
    </Card>
  );
}

export default function Advertising() {
  const [keywords, setKeywords] = useStored<Keyword[] | null>('adKeywords', null);
  const [campaigns, setCampaigns] = useStored<Campaign[] | null>('adCampaigns', null);
  const [rivals, setRivals] = useStored<string[]>('adRivals', NO_RIVALS);
  const [runs] = useStored<MarketRun[]>('marketRuns', NO_RUNS);
  const [gsc] = useStored<GscData>('gsc', null);
  const [copy, setCopy] = useStored<AdCopy>('adCopy', COPY0);
  const [kwStatus, setKwStatus] = useState<Status>(null);
  const [cpStatus, setCpStatus] = useState<Status>(null);
  const [rival, setRival] = useState('');
  const rivalRef = useRef<HTMLInputElement>(null);

  const loadKeywords = async (f: File) => {
    const r = await readFile(f, readKeywordPlanner);
    if (!r.ok) return setKwStatus({ ok: false, text: r.error });
    setKeywords(r.data.keywords ?? null); setKwStatus({ ok: true, text: `${f.name} read.` });
  };
  const loadCampaigns = async (f: File) => {
    const r = await readFile(f, readCampaigns);
    if (!r.ok) return setCpStatus({ ok: false, text: r.error });
    setCampaigns(r.data.campaigns ?? null); setCpStatus({ ok: true, text: `${f.name} read.` });
  };

  const addRival = (e: FormEvent) => {
    e.preventDefault();
    const el = rivalRef.current;
    const h = rival.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/.*$/, '');
    if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(h)) { el?.setCustomValidity('Enter a website like competitor.com'); el?.reportValidity(); return; }
    el?.setCustomValidity('');
    setRivals((list) => [...new Set([...list, h])].slice(-20));
    setRival('');
  };

  const editCopy = (k: keyof AdCopy, max: number) => (e: { target: { value: string } }) => setCopy({ ...copy, [k]: e.target.value.slice(0, max) });

  return (
    <>
      <PageHead title="Advertising" lede="Pick keywords worth paying for, see which campaigns earn their money, find out which competitors advertise and look at their ads, and check ad text before it goes live." />

      <Section title="Keyword ideas" className="mt-0!">
        <Card>
          <p className="mt-0 text-sm text-muted">Google Keyword Planner is free with a Google Ads account (no ads need to run). Open Keyword Planner, Discover new keywords, then Download keyword ideas as CSV, and add the file here.</p>
          <Drop title="Choose or drop the Keyword Planner file" onFile={loadKeywords} status={kwStatus} />
        </Card>
        <Keywords keywords={keywords} gsc={gsc} />
      </Section>

      <Section title="Campaign results">
        <Card>
          <p className="mt-0 text-sm text-muted">In Google Ads open Campaigns and choose Download, CSV. In Meta Ads Manager choose Export, CSV. Zoomly reads spend, clicks, conversions and conversion value.</p>
          <Drop title="Choose or drop a campaign report" onFile={loadCampaigns} status={cpStatus} />
        </Card>
        <Campaigns list={campaigns} />
      </Section>

      <Section title={'Competitors\u2019 ads'}>
        <Rivals run={runs[0]} extra={rivals} />
        <form onSubmit={addRival} className="mt-2.5 flex flex-wrap items-center gap-2.5">
          <Input ref={rivalRef} className="w-auto flex-[1_1_240px]" placeholder="competitor.com" aria-label="Competitor website" value={rival}
            onChange={(e) => { setRival(e.target.value); e.target.setCustomValidity(''); }} />
          <Button kind="ghost" small type="submit">Add website</Button>
        </form>
      </Section>

      <Section title="Check a Google search ad">
        <Card>
          <Grid cols={2}>
            <Field label="Headlines" hint="one per line, up to 15">{(id) => <TextArea id={id} className="min-h-[150px]" value={copy.headlines} onChange={editCopy('headlines', 5000)} />}</Field>
            <Field label="Descriptions" hint="one per line, up to 4">{(id) => <TextArea id={id} className="min-h-[150px]" value={copy.descriptions} onChange={editCopy('descriptions', 5000)} />}</Field>
          </Grid>
          <Field label="Main keyword" className="mt-2.5">{(id) => <Input id={id} value={copy.keyword} onChange={editCopy('keyword', 200)} placeholder="The search this ad is for" />}</Field>
          <AdCheck copy={copy} />
        </Card>
      </Section>

      <Section title="Tagged link for an ad">
        <UtmForm />
      </Section>
    </>
  );
}
