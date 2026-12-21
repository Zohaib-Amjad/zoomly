'use client';
// PR screen: where your brand and competitors are in the news, outlets worth pitching, and your media contacts.
import { useRef, useState, type FormEvent } from 'react';
import { api, useZoomly, type Sampler } from '../../client/context';
import { readStore, useStored, writeStore } from '../../client/store';
import { PREVIEW_PROMPT, cleanMentions, newSince, parsePreviewList, type Mention, type NameMentions, type PrRun } from '../../core/pr';
import { Button, Field, Grid, Input, Notice, PageHead, Progress, Row, Section, Select, TextArea, Card } from '../ui';
import { ContactForm, ContactList, EMPTY_CONTACT, type Contact, type ContactDraft } from '../pr/Contacts';
import Results from '../pr/Results';

type Setup = { brand: string; competitors: string[]; exclude: string; days: number };
type AiSetup = { brand?: { name?: string }; competitors?: Array<{ name?: string }> } | null;
const NO_RUNS: PrRun[] = [];
const NO_CONTACTS: Contact[] = [];

// The saved setup, or the brand and competitors from AI Visibility the first time.
function initialSetup(): Setup {
  const saved = readStore<Setup | null>('prSetup', null);
  if (saved) return saved;
  const ai = readStore<AiSetup>('aiSetup', null);
  return { brand: ai?.brand?.name || '', competitors: (ai?.competitors || []).map((c) => c.name || ''), exclude: '', days: 30 };
}

async function previewMentions(preview: Sampler, name: string, days: number, exclude: string[]): Promise<Mention[]> {
  let search = false;
  try { search = !!(await preview.limits?.())?.webSearch; } catch { /* no limits info */ }
  if (!search) throw new Error('Web search isn\u2019t available on this page');
  const out = await preview(PREVIEW_PROMPT(name, days), { webSearch: true, cache: false });
  // Keep only links that came back as real search results, so no made-up article reaches the list.
  const norm = (u: unknown) => String(u || '').replace(/[?#].*$/, '').replace(/\/$/, '');
  const found = new Set((out?.sources || []).map((x) => norm(typeof x === 'string' ? x : x?.url)).filter(Boolean));
  const list = parsePreviewList(out?.text || '').filter((a) => found.has(norm(a.url)));
  return cleanMentions(list, name, exclude);
}

export default function Pr() {
  const { demo, preview } = useZoomly();
  const [runs, setRuns] = useStored<PrRun[]>('prRuns', NO_RUNS);
  const [contacts, setContacts] = useStored<Contact[]>('prContacts', NO_CONTACTS);
  const [setup] = useState(initialSetup);
  const [brand, setBrand] = useState(setup.brand);
  const [comp, setComp] = useState(setup.competitors.join('\n'));
  const [ex, setEx] = useState(setup.exclude);
  const [days, setDays] = useState(setup.days);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [draft, setDraft] = useState<ContactDraft>(EMPTY_CONTACT);
  const formRef = useRef<HTMLFormElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const canRun = !demo || !!preview;

  const run = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const b = brand.trim(), competitors = comp.split('\n').map((x) => x.trim()).filter(Boolean).slice(0, 3);
    const exclude = ex.split(',').map((x) => x.trim()).filter(Boolean);
    writeStore<Setup>('prSetup', { brand: b, competitors, exclude: ex, days });
    setError(''); setBusy([b, ...competitors].join(', '));
    try {
      let names: NameMentions[];
      if (demo) {
        if (!preview) throw new Error('Finding mentions needs Claude on this page or the deployed app.');
        names = [];
        for (const n of [b, ...competitors]) {
          try { names.push({ name: n, mentions: await previewMentions(preview, n, days, exclude), errors: [] }); }
          catch (err) {
            names.push({ name: n, mentions: [], errors: [(err as Error)?.message || 'Search failed'] });
            if ((err as { code?: string })?.code === 'not_granted') break;
          }
        }
      } else {
        const d = await api<{ names: NameMentions[] }>('pr-mentions', { json: { brand: b, competitors, days, exclude } });
        names = d.names;
      }
      const list = readStore<PrRun[]>('prRuns', NO_RUNS);
      const prev = list.find((x) => x.names[0]?.name.toLowerCase() === b.toLowerCase());
      const next: PrRun = { at: new Date().toISOString(), days, names, fresh: prev ? newSince(prev.names[0].mentions, names[0].mentions).map((a) => a.url) : [] };
      setRuns([next, ...list].slice(0, 10));
    } catch (err) {
      setError((err as Error)?.message || 'Search failed');
    } finally { setBusy(null); }
  };

  const pitch = (outlet: string) => {
    setDraft((d) => ({ ...d, outlet }));
    nameRef.current?.focus();
    formRef.current?.scrollIntoView({ block: 'center' });
  };

  return (
    <>
      <PageHead title="PR" lede="See where your brand and your competitors are in the news, find the outlets worth pitching, and keep track of the journalists you talk to." />
      <form onSubmit={run}>
        <Card>
          <Grid cols={2}>
            <Field label="Your brand">{(id) => <Input id={id} required value={brand} onChange={(e) => setBrand(e.target.value)} placeholder="Your brand name" />}</Field>
            <Field label="Competitors" hint="one per line, up to 3">{(id) => <TextArea id={id} className="min-h-[76px]" value={comp} onChange={(e) => setComp(e.target.value)} placeholder="Competitor name" />}</Field>
            <Field label="Leave out articles with" hint="optional, comma separated">{(id) => <Input id={id} value={ex} onChange={(e) => setEx(e.target.value)} placeholder="Words about another company with your name" />}</Field>
            <Field label="Period">
              {(id) => (
                <Select id={id} value={days} onChange={(e) => setDays(+e.target.value)}>
                  {[7, 30, 90].map((n) => <option key={n} value={n}>Last {n} days</option>)}
                </Select>
              )}
            </Field>
          </Grid>
          <Row className="mt-3.5">
            <Button type="submit" disabled={!canRun || !!busy}>Find mentions</Button>
            <span className="text-sm text-muted">{demo ? (preview ? 'In this preview, Claude searches the web for each name, and may ask you first.' : 'Finding mentions needs Claude on this page or the deployed app.') : 'Free: GDELT news index and Google News. Takes 10 to 30 seconds.'}</span>
          </Row>
        </Card>
      </form>
      <div className="mt-4" aria-live="polite">
        {busy && <><p className="text-sm">Searching the news for {busy}{'\u2026'}</p><Progress value={0.55} label="Searching the news" /></>}
        {error && <Notice tone="err">{error}</Notice>}
      </div>

      <Section title="Mentions">
        <Results run={runs[0]} onPitch={pitch} />
      </Section>

      <Section title="Media contacts">
        <ContactForm draft={draft} setDraft={setDraft} formRef={formRef} nameRef={nameRef}
          onAdd={(c) => setContacts((list) => [...list, c].slice(-1000))} />
        <div className="mt-3.5"><ContactList list={contacts} onRemove={(id) => setContacts((list) => list.filter((c) => c.id !== id))} /></div>
      </Section>
    </>
  );
}
