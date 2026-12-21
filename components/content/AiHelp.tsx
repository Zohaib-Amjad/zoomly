'use client';
// Free AI writing help: a key on the server (free Gemini first), Claude in the preview, or copy the prompt.
import { useRef, useState } from 'react';
import { api, useZoomly } from '../../client/context';
import { briefPrompt, improvePrompt, WRITER_SYSTEM, type ContentDraft } from '../../core/content';
import { Button, Card, CopyButton, Notice, Progress, Row } from '../ui';

type Task = 'brief' | 'improve';
type Out = { kind: 'busy'; task: Task } | { kind: 'err'; msg: string } | { kind: 'done'; task: Task; text: string; sources: string[] } | null;

const NAMES: Record<string, string> = { gemini: 'Gemini', claude: 'Claude', chatgpt: 'ChatGPT', perplexity: 'Perplexity' };
const ORDER = ['gemini', 'claude', 'chatgpt', 'perplexity'];

/** Which AI the help buttons use, or null when none is available. */
function useHelper(): string | null {
  const { demo, preview, server } = useZoomly();
  if (demo) return preview ? 'Claude, through this page' : null;
  const e = server.aiEngines || [];
  const id = ORDER.find((x) => e.includes(x));
  return id ? NAMES[id] : null;
}

function CopyPrompt({ label, make, onMissing }: { label: string; make: () => string | null; onMissing: () => void }) {
  const [done, setDone] = useState('');
  return (
    <Button kind="ghost" small onClick={async () => {
      const text = make();
      if (text === null) { onMissing(); return; }
      try { await navigator.clipboard.writeText(text); setDone('Copied'); } catch { setDone('Copy blocked'); }
    }}>{done || label}</Button>
  );
}

/** `read` saves the form (like the old readForm) and returns the current draft. */
export function AiHelp({ read }: { read: () => ContentDraft }) {
  const { demo, preview } = useZoomly();
  const help = useHelper();
  const [out, setOut] = useState<Out>(null);
  const busy = useRef(false);

  async function ask(task: Task) {
    const d = read();
    if (!d.keyword) { setOut({ kind: 'err', msg: 'Add the search phrase first.' }); return; }
    if (task === 'improve' && d.draft.trim().length < 50) { setOut({ kind: 'err', msg: 'Paste a draft first.' }); return; }
    if (busy.current) return;
    busy.current = true;
    setOut({ kind: 'busy', task });
    try {
      let text: string, sources: string[] = [];
      if (demo) {
        if (!preview) throw new Error('Claude could not answer here');
        let search = false;
        if (task === 'brief') try { search = !!(await preview.limits?.())?.webSearch; } catch { /* no limits info */ }
        const prompt = WRITER_SYSTEM + '\n\n' + (task === 'brief' ? briefPrompt(d.keyword, d.related) : improvePrompt(d.keyword, d.draft));
        const r = await preview(prompt, { webSearch: search, cache: false });
        if (!r) throw new Error('Claude could not answer here');
        text = String(r.text || '');
        sources = (r.sources || []).map((s) => (typeof s === 'string' ? s : s?.url)).filter((u): u is string => !!u);
      } else {
        const j = await api<{ text: string; sources?: string[] }>('content-ai', { json: { task, ...d } });
        text = j.text; sources = j.sources || [];
      }
      setOut({ kind: 'done', task, text, sources });
    } catch (e) {
      setOut({ kind: 'err', msg: `${(e as Error).message || 'Failed'}. You can copy the prompt into a free AI chat instead.` });
    } finally { busy.current = false; }
  }

  const promptOf = (make: (d: ContentDraft) => string) => () => { const d = read(); return d.keyword ? WRITER_SYSTEM + '\n\n' + make(d) : null; };
  const missing = () => setOut({ kind: 'err', msg: 'Add the search phrase first.' });

  return (
    <Card>
      <p className="mt-0 text-sm">
        {help ? `Uses ${help}${demo ? ', and Claude may ask you first' : ''}.`
          : demo ? 'Claude isn\u2019t available on this page yet. Copy the prompt into any free AI chat instead.'
            : 'No AI model is set up on the server. A free Gemini key turns this on (see the README). Until then, copy the prompt into any free AI chat.'}
      </p>
      <Row>
        <Button disabled={!help || out?.kind === 'busy'} onClick={() => ask('brief')}>Write a brief</Button>
        <Button kind="ghost" disabled={!help || out?.kind === 'busy'} onClick={() => ask('improve')}>Suggest improvements</Button>
        <CopyPrompt label="Copy brief prompt" make={promptOf((d) => briefPrompt(d.keyword, d.related))} onMissing={missing} />
        <CopyPrompt label="Copy improve prompt" make={promptOf((d) => improvePrompt(d.keyword, d.draft))} onMissing={missing} />
      </Row>
      <div aria-live="polite" className="mt-3">
        {out?.kind === 'busy' && (
          <>
            <p className="text-sm">{out.task === 'brief' ? 'Writing the brief' : 'Reading the draft'}… this can take a minute.</p>
            <Progress value={0.5} label="Working" />
          </>
        )}
        {out?.kind === 'err' && <Notice tone="err">{out.msg}</Notice>}
        {out?.kind === 'done' && (
          <section className="mt-4">
            <h3>{out.task === 'brief' ? 'Content brief' : 'Suggested changes'}</h3>
            <div className="text-[15px] whitespace-pre-wrap [overflow-wrap:anywhere]">{out.text}</div>
            {out.sources.length > 0 && <p className="text-sm text-muted">Sources: {out.sources.slice(0, 8).map((u) => u.replace(/^https?:\/\//, '').slice(0, 60)).join(' · ')}</p>}
            <CopyButton text={out.text} />
          </section>
        )}
      </div>
    </Card>
  );
}
