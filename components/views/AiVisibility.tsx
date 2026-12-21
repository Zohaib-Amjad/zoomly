'use client';
// AI Visibility screen: ask AI engines your customers' questions and see whether they name you.
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ENGINES, ENGINE_IDS, cleanDomain, type AiResult, type Citation, type Entity } from '../../core/ai';
import { api, useZoomly, type Sampler } from '../../client/context';
import { useStored } from '../../client/store';
import { Button, Card, Field, Grid, Input, Notice, PageHead, Pick, Progress, Row, TextArea } from '../ui';
import { AiResultView, PastChecks, type AiRun } from '../ai/parts';
import { PasteAnswers, type Job } from '../ai/PasteAnswers';

const MAX_PROMPTS = 25;

type Mode = 'auto' | 'paste';
type AiSetup = { brand: { name: string; domain: string }; competitors: Entity[]; prompts: string[]; engines: string[]; mode?: Mode };
// Stable fallbacks: useStored needs the same object on every render when nothing is saved yet.
const NO_SETUP: AiSetup = { brand: { name: '', domain: '' }, competitors: [], prompts: [], engines: [] };
const NO_RUNS: AiRun[] = [];

const parseCompetitors = (text: string): Entity[] => text.split('\n').map((l) => l.trim()).filter(Boolean).slice(0, 10).map((l) => {
  const [name, domain] = l.split(',').map((s) => s.trim());
  return /\./.test(name) && !domain ? { name: cleanDomain(name), domain: cleanDomain(name) } : { name, domain: cleanDomain(domain) };
});
const parsePrompts = (text: string) => [...new Set(text.split('\n').map((l) => l.trim()).filter(Boolean))].slice(0, MAX_PROMPTS);

type Status = { tone: 'err' | 'warn'; text: string } | { progress: number; total: number } | null;
type Answer = { answer?: string; citations?: Citation[]; model?: string };

async function askPreview(preview: Sampler, prompt: string): Promise<Answer> {
  let search = false;
  try { search = !!(await preview.limits?.())?.webSearch; } catch { /* no limits info: answer without search */ }
  const out = await preview('Answer the way you would answer a member of the public. Name specific companies, products or websites where that helps, and keep the answer under 250 words.\n\nQuestion: ' + prompt, { webSearch: search, cache: false });
  if (!out) throw new Error('Claude could not answer here');
  const cites = (out.sources || []).map((s) => (typeof s === 'string' ? s : s?.url)).filter(Boolean);
  return { answer: String(out.text || ''), citations: cites };
}

export default function AiVisibility() {
  const { demo, preview, server } = useZoomly();
  const [setup, setSetup] = useStored<AiSetup>('aiSetup', NO_SETUP);
  const [runs, setRuns] = useStored<AiRun[]>('aiRuns', NO_RUNS);
  // Engines this copy of Zoomly can run: the server's keys, or Claude through the preview page.
  const avail: string[] = demo ? (preview ? ['claude'] : []) : server.aiEngines || [];

  const [name, setName] = useState(setup.brand.name);
  const [domain, setDomain] = useState(setup.brand.domain);
  const [compText, setCompText] = useState(() => setup.competitors.map((c) => [c.name, c.domain].filter(Boolean).join(', ')).join('\n'));
  const [promptText, setPromptText] = useState(() => setup.prompts.join('\n'));
  const [modePref, setModePref] = useState<Mode | undefined>(setup.mode);
  // null: use the default set for the mode, like a fresh form
  const [picked, setPicked] = useState<string[] | null>(setup.engines.length ? setup.engines : null);
  const [current, setCurrent] = useState<AiRun | null>(null);
  const [status, setStatus] = useState<Status>(null);
  const [paste, setPaste] = useState<{ jobs: Job[]; setup: AiSetup } | null>(null);
  const [busy, setBusy] = useState(false);
  const outRef = useRef<HTMLDivElement>(null);
  const pasteRef = useRef<HTMLDivElement>(null);
  const statusRef = useRef<HTMLDivElement>(null);
  const live = useRef(true);
  const scrollTo = useRef<'out' | 'paste' | 'status' | null>(null);
  useEffect(() => () => { live.current = false; }, []);
  useEffect(() => {
    const el = { out: outRef, paste: pasteRef, status: statusRef }[scrollTo.current || 'out'].current;
    if (scrollTo.current && el) el.scrollIntoView({ block: 'start' });
    scrollTo.current = null;
  });

  const run = current || runs[0] || null;
  const mode: Mode = modePref === 'paste' || !avail.length ? 'paste' : 'auto';
  const chosen = picked && picked.length ? picked : mode === 'paste' ? ENGINE_IDS : avail;
  const enabled = (id: string) => mode === 'paste' || avail.includes(id);
  const engines = ENGINE_IDS.filter((id) => enabled(id) && chosen.includes(id));
  const nPrompts = parsePrompts(promptText).length, nChecks = nPrompts * engines.length;

  const note = demo
    ? (preview ? 'In this preview, automatic checks run on Claude through this page, and Claude may ask you first. Pasting answers works for every model.' : 'This preview can\u2019t reach the AI models by itself. Paste answers from the free ChatGPT, Gemini, Claude or Perplexity websites.')
    : (avail.length ? '' : 'No AI model is connected yet, so paste answers from their free websites. A free Gemini key from Google AI Studio turns on automatic checks (see the README).');

  const saveSetup = (extra: Partial<AiSetup> = {}): AiSetup => {
    const s: AiSetup = { brand: { name: name.trim(), domain: cleanDomain(domain) }, competitors: parseCompetitors(compText), prompts: parsePrompts(promptText), engines, mode, ...extra };
    setSetup(s);
    return s;
  };

  const readSetup = (): AiSetup | null => {
    const s = saveSetup();
    if (!s.brand.name || !s.prompts.length || !s.engines.length) { setStatus({ tone: 'err', text: 'Add your brand, at least one question and at least one AI model.' }); return null; }
    setStatus(null);
    return s;
  };

  const finish = (brand: AiSetup['brand'], competitors: Entity[], results: AiResult[]) => {
    const done: AiRun = { at: new Date().toISOString(), brand, competitors, results };
    const ok = results.filter((r) => !r.error).length;
    if (ok) {
      setRuns((prev) => [done, ...prev].slice(0, 12));
      setCurrent(done);
    }
    if (!live.current) return;
    if (!ok) setStatus({ tone: 'err', text: `None of the checks worked. ${results[0]?.error || ''}` });
    else if (ok < results.length) setStatus({ tone: 'warn', text: `${results.length - ok} of ${results.length} checks failed. The rest are below.` });
    else setStatus(null);
    setPaste(null);
    scrollTo.current = 'out';
  };

  const runChecks = async (s: AiSetup) => {
    const list = s.prompts.flatMap((prompt) => s.engines.map((engine) => ({ prompt, engine })));
    const results: AiResult[] = [];
    setBusy(true);
    setStatus({ progress: 0, total: list.length });
    let next = 0;
    const worker = async () => {
      while (next < list.length) {
        const j = list[next++];
        try {
          const d = demo && preview ? await askPreview(preview, j.prompt) : await api<Answer>('ai-check', { json: { engine: j.engine, prompt: j.prompt } });
          results.push({ ...j, answer: String(d.answer || '').slice(0, 6000), citations: (d.citations || []).slice(0, 30), model: d.model || '' });
        } catch (e) {
          const err = e as Error & { code?: string };
          results.push({ ...j, error: err.message || 'Failed' });
          if (err?.code === 'not_granted' || err?.code === 'rate_limited') break;
        }
        if (live.current) setStatus({ progress: results.length, total: list.length });
      }
    };
    await Promise.all(Array.from({ length: demo ? 1 : 3 }, worker));
    const order = new Map(list.map((j, i) => [j.prompt + '\u0000' + j.engine, i]));
    results.sort((a, b) => (order.get(a.prompt + '\u0000' + a.engine) ?? 0) - (order.get(b.prompt + '\u0000' + b.engine) ?? 0));
    if (live.current) setBusy(false);
    finish(s.brand, s.competitors, results);
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const s = readSetup();
    if (!s) return;
    if (mode === 'paste') {
      setPaste({ jobs: s.prompts.flatMap((prompt) => s.engines.map((engine) => ({ prompt, engine }))), setup: s });
      scrollTo.current = 'paste';
    } else {
      setPaste(null);
      void runChecks(s);
    }
  };

  const onPasted = (answers: string[]) => {
    if (!paste) return;
    const { jobs, setup: s } = paste;
    const results: AiResult[] = jobs.map((j, i) => ({ ...j, answer: (answers[i] || '').trim().slice(0, 6000), citations: [], source: 'paste' })).filter((r) => r.answer);
    if (!results.length) { setStatus({ tone: 'err', text: 'Paste at least one answer first.' }); scrollTo.current = 'status'; return; }
    finish(s.brand, s.competitors, results);
  };

  const changeMode = (m: Mode) => {
    saveSetup({ mode: m, engines: [] });
    setModePref(m);
    setPicked(null);
  };

  const toggle = (id: string, on: boolean) => {
    const base = engines;
    setPicked(on ? [...new Set([...base, id])] : base.filter((x) => x !== id));
  };

  return (
    <>
      <PageHead title="AI Visibility" lede="Ask AI assistants the questions your customers ask, and see whether they name your brand, where in the answer, and which competitors they name instead." />
      {note && <Notice>{note}</Notice>}
      <form onSubmit={onSubmit}>
        <Card>
          <Grid>
            <Field label="Your brand">{(id) => <Input id={id} required placeholder="Your business name" value={name} onChange={(e) => setName(e.target.value)} />}</Field>
            <Field label="Your website">{(id) => <Input id={id} placeholder="yourwebsite.com" value={domain} onChange={(e) => setDomain(e.target.value)} />}</Field>
          </Grid>
          <Grid className="mt-3.5">
            <Field label="Competitors" hint="one per line: name, website">{(id) => <TextArea id={id} placeholder={'Competitor name, competitor.com\nOne competitor per line'} value={compText} onChange={(e) => setCompText(e.target.value)} />}</Field>
            <Field label="Questions customers ask" hint={`one per line, up to ${MAX_PROMPTS}`}>{(id) => <TextArea id={id} required placeholder="One customer question per line" value={promptText} onChange={(e) => setPromptText(e.target.value)} />}</Field>
          </Grid>
          <fieldset className="mt-3.5 flex flex-wrap gap-2 border-0 p-0">
            <legend className="mb-1.5 p-0 text-sm font-semibold">How to get the answers</legend>
            <Pick type="radio" name="ai-mode" value="auto" label="Ask automatically" checked={mode === 'auto'} disabled={!avail.length} note={avail.length ? undefined : 'no model connected'} onChange={() => changeMode('auto')} />
            <Pick type="radio" name="ai-mode" value="paste" label="Paste answers myself" note="free" checked={mode === 'paste'} onChange={() => changeMode('paste')} />
          </fieldset>
          <fieldset className="mt-3.5 flex flex-wrap gap-2 border-0 p-0">
            <legend className="mb-1.5 p-0 text-sm font-semibold">AI models</legend>
            {ENGINE_IDS.map((id) => {
              const on = enabled(id);
              return <Pick key={id} type="checkbox" name="engine" value={id} label={ENGINES[id].name} disabled={!on} note={on ? undefined : 'not set up'}
                checked={on && chosen.includes(id)} onChange={(e) => toggle(id, e.target.checked)} />;
            })}
          </fieldset>
          <Row className="mt-3.5">
            <Button type="submit" disabled={busy}>{mode === 'paste' ? 'Next: paste answers' : 'Run checks'}</Button>
            <span className="text-sm text-muted" aria-live="polite">{nPrompts && engines.length ? `${nChecks} answer${nChecks === 1 ? '' : 's'} to check` : ''}</span>
          </Row>
        </Card>
      </form>

      <div ref={statusRef} className="mt-4" aria-live="polite">
        {status && 'tone' in status && <Notice tone={status.tone}>{status.text}</Notice>}
        {status && 'progress' in status && (
          <>
            <p className="mb-1 text-sm">Asking {status.total} questions… {status.progress} done</p>
            <Progress value={status.total ? status.progress / status.total : 0} label="Checks done" />
          </>
        )}
      </div>

      {paste && <PasteAnswers key={paste.jobs.map((j) => j.engine + j.prompt).join('|')} ref={pasteRef} jobs={paste.jobs} onDone={onPasted} />}

      <div ref={outRef}>{run && <AiResultView run={run} runs={runs} />}</div>

      {runs.length > 1 && <PastChecks runs={runs} onPick={(i) => { setCurrent(runs[i]); window.scrollTo(0, 0); }} />}
    </>
  );
}
