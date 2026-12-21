'use client';
// Local screen: check that your website matches your Google listing, write the structured data,
// read your reviews, and import your Business Profile performance export. All free.
import { useRef, useState, type FormEvent } from 'react';
import { api, useZoomly } from '../../client/context';
import { useStored } from '../../client/store';
import { HOURS_HELP, parseReviews, perfSummary, schemaFor, type LocalBiz, type LocalScan, type PerfSummary } from '../../core/local';
import { NapResult } from '../local/NapResult';
import { PerfResult } from '../local/Perf';
import { ReviewsResult } from '../local/Reviews';
import { Button, Card, CopyButton, Field, FileDrop, Grid, Input, Muted, Notice, PageHead, Progress, Row, Section, Select, TextArea } from '../ui';

const TYPES = ['LocalBusiness', 'Store', 'Restaurant', 'CafeOrCoffeeShop', 'Bakery', 'BeautySalon', 'Dentist', 'MedicalClinic', 'AutoRepair', 'Plumber', 'Electrician', 'RealEstateAgent', 'LegalService', 'Hotel', 'ProfessionalService'];
const EMPTY: LocalBiz = { name: '', phone: '', address: '', website: '', hours: '', type: 'LocalBusiness' };

type Status = { kind: 'busy' } | { kind: 'warn' | 'err'; msg: string } | null;

export default function Local() {
  const { demo } = useZoomly();
  const [stored, setStored] = useStored<LocalBiz>('localBiz', EMPTY);
  const [scan, setScan] = useStored<LocalScan | null>('localScan', null);
  const [reviewsText, setReviewsText] = useStored<string>('localReviews', '');
  const [perf, setPerf] = useStored<PerfSummary | null>('localPerf', null);

  const [biz, setBiz] = useState<LocalBiz>(() => ({ ...EMPTY, ...stored }));
  const [reviewsDraft, setReviewsDraft] = useState(reviewsText);
  const [reviewsRead, setReviewsRead] = useState(false);
  const [perfErr, setPerfErr] = useState('');
  const [status, setStatus] = useState<Status>(null);
  const busy = useRef(false);
  const napRef = useRef<HTMLDivElement>(null);

  // Trimmed values, as the old screen saved them.
  const readBiz = (b: LocalBiz = biz): LocalBiz => {
    const t: LocalBiz = { name: b.name.trim(), phone: b.phone.trim(), address: b.address.trim(), website: b.website.trim(), hours: b.hours.trim(), type: b.type };
    setStored(t);
    return t;
  };
  const set = (k: keyof LocalBiz) => (e: { target: { value: string } }) => setBiz((b) => ({ ...b, [k]: e.target.value }));
  const schema = schemaFor(readOnly(biz));

  async function submit(e: FormEvent) {
    e.preventDefault();
    const b = readBiz();
    if (demo) { setStatus({ kind: 'warn', msg: 'This preview has no server, so it can\u2019t read your website. The check runs in the deployed app. Your details and the structured data below are saved.' }); return; }
    if (!b.website) { setStatus({ kind: 'err', msg: 'Add your website to check it.' }); return; }
    if (busy.current) return;
    busy.current = true;
    setStatus({ kind: 'busy' });
    try {
      const d = await api<LocalScan>('local-scan', { json: { website: b.website } });
      setScan(d);
      setStatus(null);
      requestAnimationFrame(() => napRef.current?.scrollIntoView({ block: 'start' }));
    } catch (err) {
      setStatus({ kind: 'err', msg: (err as Error).message || 'Check failed' });
    } finally { busy.current = false; }
  }

  function readReviews() {
    setReviewsText(reviewsDraft.slice(0, 200000));
    readBiz();
    setReviewsRead(true);
  }

  async function loadPerf(files: File[]) {
    const p = perfSummary(await files[0].text());
    if (!p) { setPerfErr('That file has no number columns Zoomly can read. Use the CSV from Business Profile Performance.'); return; }
    setPerfErr('');
    setPerf(p);
  }

  const hasReviews = parseReviews(reviewsText).length > 0;

  return (
    <>
      <PageHead title="Local" lede="Make sure your website and your Google listing say the same thing, add the business details Google reads, and keep on top of your reviews." />
      <form onSubmit={submit}>
        <Card>
          <h3>Your business, as on your Google listing</h3>
          <Grid>
            <Field label="Business name">{(id) => <Input id={id} required value={biz.name} onChange={set('name')} onBlur={() => readBiz()} placeholder="Your business name" />}</Field>
            <Field label="Phone">{(id) => <Input id={id} value={biz.phone} onChange={set('phone')} onBlur={() => readBiz()} placeholder="Phone number as on your listing" />}</Field>
            <Field label="Address" hint="street, city, country">{(id) => <Input id={id} value={biz.address} onChange={set('address')} onBlur={() => readBiz()} placeholder="Street, city, country" />}</Field>
            <Field label="Website">{(id) => <Input id={id} value={biz.website} onChange={set('website')} onBlur={() => readBiz()} placeholder="yourwebsite.com" />}</Field>
            <Field label="Type of business">
              {(id) => (
                <Select id={id} value={biz.type} onChange={(e) => { const b = { ...biz, type: e.target.value }; setBiz(b); readBiz(b); }}>
                  {TYPES.map((t) => <option key={t}>{t}</option>)}
                </Select>
              )}
            </Field>
            <Field label="Opening hours" hint="one line each">
              {(id) => <TextArea id={id} className="min-h-[76px]" value={biz.hours} onChange={set('hours')} onBlur={() => readBiz()} placeholder={'Mo-Fr 09:00-22:00\nSa-Su 10:00-23:00'} title={HOURS_HELP} />}
            </Field>
          </Grid>
          <Row className="mt-3.5">
            <Button type="submit" disabled={status?.kind === 'busy'}>Save and check my website</Button>
            <span className="text-sm text-muted">{demo ? 'The website check runs in the deployed app. Everything else works here.' : 'Free: reads your home page and contact pages.'}</span>
          </Row>
        </Card>
      </form>
      <div aria-live="polite" className="mt-4">
        {status?.kind === 'busy' && <><p className="text-sm">Reading your website…</p><Progress value={0.6} label="Reading your website" /></>}
        {(status?.kind === 'warn' || status?.kind === 'err') && <Notice tone={status.kind}>{status.msg}</Notice>}
      </div>

      <Section title="Website and listing match">
        <div ref={napRef} className="scroll-mt-4">
          {scan ? <NapResult biz={readOnly(biz)} scan={scan} /> : <Muted>Save your details to check your website.</Muted>}
        </div>
      </Section>

      <Section title="Structured data for your site">
        <Card>
          <p className="mt-0 text-sm text-muted">Paste this into your site{'\u2019'}s &lt;head&gt; inside &lt;script type=&quot;application/ld+json&quot;&gt;. It tells Google your name, phone, address and hours.</p>
          <pre className="rounded-xl bg-soft p-3 font-mono text-[13px] leading-[1.45] whitespace-pre-wrap [overflow-wrap:anywhere]">{schema}</pre>
          <CopyButton text={() => `<script type="application/ld+json">\n${schema}\n</script>`} />
        </Card>
      </Section>

      <Section title="Reviews">
        <Card>
          <Field label="Paste your reviews" hint={'one review per block, with a blank line between; a rating like "5 stars" or "4/5" at the start'}>
            {(id) => <TextArea id={id} className="min-h-[150px]" value={reviewsDraft} onChange={(e) => setReviewsDraft(e.target.value)} placeholder={'5 stars\nThe review text\n\n2 stars\nThe next review'} />}
          </Field>
          <Row className="mt-2.5">
            <Button onClick={readReviews}>Read reviews</Button>
            <span className="text-sm text-muted">Read on this page, free. Copy them from your Google listing or a review export.</span>
          </Row>
        </Card>
        {hasReviews ? <ReviewsResult key={reviewsText} text={reviewsText} bizName={stored.name} />
          : reviewsRead && <Notice tone="err" className="mt-4">No reviews found. Put a blank line between reviews.</Notice>}
      </Section>

      <Section title="Business Profile performance">
        <Card>
          <p className="mt-0 text-sm text-muted">In your Business Profile, open Performance and download the report as a CSV file (free), then add it here: calls, website clicks, direction requests and searches.</p>
          <FileDrop accept=".csv,text/csv" onFiles={loadPerf} title="Choose or drop the CSV file" />
        </Card>
        {perfErr ? <Notice tone="err" className="mt-4">{perfErr}</Notice> : perf && <PerfResult p={perf} />}
      </Section>
    </>
  );
}

/** The form values trimmed, without saving them. */
function readOnly(b: LocalBiz): LocalBiz {
  return { name: b.name.trim(), phone: b.phone.trim(), address: b.address.trim(), website: b.website.trim(), hours: b.hours.trim(), type: b.type };
}
