'use client';
// Social screen: import your free post exports, see what works and when, check a caption before posting,
// and keep a posting plan. Everything runs in the browser; nothing is sent anywhere.
import { useState, type FormEvent } from 'react';
import { readStore, useStored } from '../../client/store';
import { LIMITS, checkCaption, mergePosts, readPosts, type PlanItem, type Post } from '../../core/social';
import { Button, Card, Field, FileDrop, Grid, Notice, PageHead, Row, Section, Select, TextArea, Input } from '../ui';
import CheckList from '../social/CheckList';
import Plan, { STATUSES } from '../social/Plan';
import Summary from '../social/Summary';

const NETS = ['Facebook', 'Instagram', 'LinkedIn', 'X'];
const RANGES: Array<[number, string]> = [[0, 'All dates in the files'], [90, 'Last 90 days'], [30, 'Last 30 days']];
const today = () => new Date().toISOString().slice(0, 10);
const NO_POSTS: Post[] = [];
const NO_PLAN: PlanItem[] = [];
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

export default function Social() {
  const [posts, setPosts] = useStored<Post[]>('socialPosts', NO_POSTS);
  const [plan, setPlan] = useStored<PlanItem[]>('socialPlan', NO_PLAN);
  const [caption, setCaption] = useStored<string>('socialCaption', '');
  const [net, setNet] = useState('');
  const [range, setRange] = useState(0);
  const [capNet, setCapNet] = useState('LinkedIn');
  const [status, setStatus] = useState<{ ok: boolean; lines: string[] } | null>(null);
  const [form, setForm] = useState({ date: today(), platform: NETS[0], status: STATUSES[0], text: '' });

  const load = async (files: File[]) => {
    const msgs: string[] = []; let all = readStore<Post[]>('socialPosts', NO_POSTS), added = 0;
    for (const f of files) {
      if (f.size > 20e6) { msgs.push(`${f.name}: file is larger than 20 MB.`); continue; }
      const r = readPosts(await f.text(), f.name, net);
      if (r.error !== undefined) msgs.push(`${f.name}: ${r.error}`);
      else { all = mergePosts(all, r.posts); added += r.posts.length; msgs.push(`${f.name}: ${r.posts.length} ${r.platform} posts read.`); }
    }
    if (added) setPosts(all.slice(0, 20000));
    setStatus({ ok: added > 0, lines: msgs });
  };

  const add = (text: string, platform: string, date: string, st: string) => {
    setPlan((p) => [...p, { id: newId(), date, platform, text: text.slice(0, 5000), status: st }].slice(-500));
  };
  const submitPlan = (e: FormEvent) => {
    e.preventDefault();
    add(form.text.trim(), form.platform, form.date, form.status);
    setForm((f) => ({ ...f, text: '' }));
  };

  const cap = caption.trim() ? checkCaption(caption, capNet) : null;

  return (
    <>
      <PageHead title="Social" lede="See which posts work and when, check a caption before it goes out, and keep a posting plan. It reads the free post exports each network gives you, so the numbers are your own." />
      <Card>
        <h3>Add your post exports</h3>
        <ul className="mt-0 mb-2.5 pl-[18px] text-sm text-muted">
          <li><b>Facebook and Instagram:</b> Meta Business Suite, Insights, Content, then Export data as CSV.</li>
          <li><b>LinkedIn page:</b> Analytics, Posts (or Content), then Export.</li>
          <li><b>X:</b> analytics.x.com, Posts, then Export data.</li>
        </ul>
        <Field label="Network" className="mb-2.5 max-w-xs">
          {(id) => (
            <Select id={id} value={net} onChange={(e) => setNet(e.target.value)}>
              <option value="">Work it out from the file</option>
              {NETS.map((n) => <option key={n}>{n}</option>)}
            </Select>
          )}
        </Field>
        <FileDrop accept=".csv,.tsv,text/csv" multiple onFiles={load} title="Choose or drop CSV files" hint="Read in your browser and kept on this device" />
        {status && <Notice tone={status.ok ? 'ok' : 'err'} className="mt-3 mb-0">{status.lines.map((l, i) => <span key={i} className="block">{l}</span>)}</Notice>}
        {posts.length > 0 && (
          <Row className="mt-2.5">
            <span className="text-sm text-muted">{posts.length} posts saved on this device.</span>
            <Button kind="ghost" small onClick={() => { setPosts([]); setStatus(null); }}>Remove all posts</Button>
          </Row>
        )}
      </Card>

      <Section title="What works" aside={
        <Select aria-label="Date range" className="w-auto" value={range} onChange={(e) => setRange(+e.target.value)}>
          {RANGES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </Select>
      }>
        <Summary posts={posts} range={range} />
      </Section>

      <Section title="Check a caption">
        <Card>
          <Field label="For" className="mb-2.5 max-w-xs">
            {(id) => (
              <Select id={id} value={capNet} onChange={(e) => setCapNet(e.target.value)}>
                {Object.keys(LIMITS).map((n) => <option key={n}>{n}</option>)}
              </Select>
            )}
          </Field>
          <Field label="Caption">
            {(id) => <TextArea id={id} className="min-h-[120px]" placeholder="Write or paste the post" value={caption} onChange={(e) => setCaption(e.target.value.slice(0, 70000))} />}
          </Field>
          {cap && (
            <>
              <Row className="mt-3 mb-1.5"><b>{cap.score}/100</b><span className="text-sm text-muted">{cap.note}</span></Row>
              <CheckList checks={cap.checks} />
            </>
          )}
          <Row className="mt-2.5">
            <Button kind="ghost" small onClick={() => { const t = caption.trim(); if (t) add(t, NETS.includes(capNet) ? capNet : 'LinkedIn', today(), 'Ready'); }}>Add to plan</Button>
          </Row>
        </Card>
      </Section>

      <Section title="Posting plan">
        <form onSubmit={submitPlan}>
          <Card>
            <Grid cols={3}>
              <Field label="Date">{(id) => <Input id={id} type="date" required value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />}</Field>
              <Field label="Network">
                {(id) => <Select id={id} value={form.platform} onChange={(e) => setForm({ ...form, platform: e.target.value })}>{NETS.map((n) => <option key={n}>{n}</option>)}</Select>}
              </Field>
              <Field label="Status">
                {(id) => <Select id={id} value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>{STATUSES.map((s) => <option key={s}>{s}</option>)}</Select>}
              </Field>
            </Grid>
            <Field label="Post" className="mt-2.5">
              {(id) => <TextArea id={id} required className="min-h-20" placeholder="What the post says or is about" value={form.text} onChange={(e) => setForm({ ...form, text: e.target.value })} />}
            </Field>
            <Row className="mt-2.5">
              <Button type="submit">Add to plan</Button>
              <span className="text-sm text-muted">Kept on this device. Zoomly doesn{'\u2019'}t post for you.</span>
            </Row>
          </Card>
        </form>
        <div className="mt-3.5"><Plan plan={plan} onChange={setPlan} /></div>
      </Section>
    </>
  );
}
