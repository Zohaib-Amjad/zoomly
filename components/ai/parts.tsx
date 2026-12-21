'use client';
// Small pieces of the AI Visibility screen: share bars, the expandable issue rows and the results of one check.
import type { ReactNode } from 'react';
import { analyzeAnswer, engineName, summarize, type AiResult, type Entity } from '../../core/ai';
import { pct, when } from '../../core/format';
import { Card, Grid, Section, Stat, Tag, TableWrap, cx } from '../ui';

/** One saved check, as stored in `zoomly:aiRuns`. */
export type AiRun = { at: string; brand: { name: string; domain: string }; competitors: Entity[]; results: AiResult[] };

/** Share bar: the brand in green, everyone else in grey. */
export function ShareBar({ value, me }: { value: number; me: boolean }) {
  return (
    <span className="mt-1.5 block h-2.5 min-w-20 overflow-hidden rounded-full bg-soft">
      <i className={cx('block h-full rounded-full', me ? 'bg-brand' : 'bg-muted')} style={{ width: `${Math.max(0, Math.min(100, value * 100)).toFixed(1)}%` }} />
    </span>
  );
}

type Dot = 'ok' | 'warn' | 'err' | 'note';
const dotClass: Record<Dot, string> = { ok: 'bg-brand', warn: 'bg-warn', err: 'bg-err', note: 'bg-note' };

/** A bordered list of expandable rows. */
export function IssueList({ children }: { children: ReactNode }) {
  return <ul className="m-0 list-none overflow-hidden rounded-2xl border border-line p-0 [&>li+li]:border-t [&>li+li]:border-line">{children}</ul>;
}

export function IssueRow({ dot, title, aside, children }: { dot: Dot; title: ReactNode; aside: ReactNode; children: ReactNode }) {
  return (
    <li>
      <details className="group">
        <summary className="grid min-h-11 cursor-pointer list-none grid-cols-[14px_minmax(0,1fr)_auto] items-center gap-3 px-[18px] py-3.5 group-open:bg-soft [&::-webkit-details-marker]:hidden">
          <span aria-hidden="true" className={cx('size-3 rounded-full', dotClass[dot])} />
          <span className="[overflow-wrap:anywhere]">{title}</span>
          {aside}
        </summary>
        {children}
      </details>
    </li>
  );
}

/** The dashboard for one check: headline numbers, who gets named, gaps, each question and each answer. */
export function AiResultView({ run, runs }: { run: AiRun; runs: AiRun[] }) {
  const sm = summarize(run.results, run.brand, run.competitors);
  const engines = Object.keys(sm.byEngine);
  const prev = runs.find((r) => r.at < run.at && r.brand.name === run.brand.name);
  const delta = prev ? Math.round((sm.visibility - summarize(prev.results, prev.brand, prev.competitors).visibility) * 100) : null;
  const stats: Array<[string, string, string]> = [
    ['Visibility', pct(sm.visibility), `named in ${sm.runs ? Math.round(sm.visibility * sm.runs) : 0} of ${sm.runs} answers${delta !== null ? `, ${delta >= 0 ? 'up' : 'down'} ${Math.abs(delta)} points` : ''}`],
    ['Share of voice', pct(sm.shareOfVoice), 'of all brand mentions'],
    ['Average position', sm.avgPosition ? '#' + sm.avgPosition.toFixed(1) : '\u2013', 'order named, when named'],
    ['Website cited', pct(sm.citedRate), 'answers linking your site'],
  ];
  return (
    <>
      <Section title={`${run.brand.name} in AI answers`}>
        <p className="mt-0 text-sm text-muted">{when(run.at)} · {sm.runs} answers from {engines.map(engineName).join(', ') || 'no model'}{sm.failed ? ` · ${sm.failed} failed` : ''}</p>
        <Grid cols={4}>{stats.map(([l, n, d]) => <Stat key={l} value={n} label={l} sub={d} />)}</Grid>
      </Section>

      {engines.length > 1 && (
        <Section title="By AI model">
          <TableWrap card={false}>
            <table><tbody>{engines.map((e) => { const x = sm.byEngine[e]; return (
              <tr key={e}><th scope="row" className="text-[15px] font-normal text-ink">{engineName(e)}</th><td><ShareBar value={x.mentioned / x.runs} me /></td><td className="num">{x.mentioned} of {x.runs}</td></tr>
            ); })}</tbody></table>
          </TableWrap>
        </Section>
      )}

      <Section title="Who gets named">
        <p className="mt-0 text-sm text-muted">Share of answers that name each brand.</p>
        <TableWrap card={false}>
          <table><tbody>{sm.voice.map((v) => (
            <tr key={v.name} className={v.me ? 'font-semibold' : undefined}>
              <th scope="row" className={cx('text-[15px] text-ink', v.me ? 'font-semibold' : 'font-normal')}>{v.name}{v.me && <> <Tag live>You</Tag></>}</th>
              <td><ShareBar value={v.rate} me={v.me} /></td><td className="num">{pct(v.rate)}</td>
            </tr>
          ))}</tbody></table>
        </TableWrap>
      </Section>

      {sm.gaps.length > 0 && (
        <Section title={'Questions where competitors show up and you don\u2019t'}>
          <IssueList>{sm.gaps.map((g) => (
            <IssueRow key={g.prompt} dot="warn" title={g.prompt} aside={<span className="font-head text-[15px] font-bold">{g.rivals.length}</span>}>
              <div className="py-1 pr-[18px] pl-11 text-[15px] text-muted">Named instead: {g.rivals.join(', ')}. A page on your site that answers this question directly, with your brand name in it, gives these models something to cite.</div>
            </IssueRow>
          ))}</IssueList>
        </Section>
      )}

      <Section title="Question by question">
        <p className="mt-0 text-sm text-muted">#1 means named first. {'\u2197'} means the answer links your website.</p>
        <TableWrap card={false}>
          <table>
            <thead><tr><th scope="col">Question</th>{engines.map((e) => <th key={e} scope="col" className="num">{engineName(e)}</th>)}<th scope="col">Competitors named</th></tr></thead>
            <tbody>{sm.prompts.map((p) => (
              <tr key={p.prompt}>
                <td>{p.prompt}</td>
                {engines.map((e) => {
                  const x = p.engines[e];
                  if (!x) return <td key={e} className="num text-muted">{'\u2013'}</td>;
                  return <td key={e} className="num">{x.mentioned
                    ? <span className="font-bold text-brand" title={`Named${x.cited ? ' and linked' : ''}`}>#{x.position}{x.cited ? ' \u2197' : ''}</span>
                    : <span className="font-semibold text-err">No</span>}</td>;
                })}
                <td className="text-sm">{p.rivals.length ? p.rivals.join(', ') : <span className="text-muted">none</span>}</td>
              </tr>
            ))}</tbody>
          </table>
        </TableWrap>
      </Section>

      <Section title="Full answers">
        <IssueList>{run.results.map((r, i) => {
          const a = analyzeAnswer(r.answer, run.brand, run.competitors, r.citations);
          return (
            <IssueRow key={i} dot={r.error ? 'err' : a.mentioned ? 'ok' : 'note'} title={`${engineName(r.engine)}: ${r.prompt}`}
              aside={<span className="text-sm text-muted">{r.error ? 'failed' : a.mentioned ? 'named #' + a.position : 'not named'}</span>}>
              <div className="py-1 pr-[18px] pb-3.5 pl-11 text-[15px] [overflow-wrap:anywhere] whitespace-pre-wrap">
                {r.error ? <p className="whitespace-normal text-err">{r.error}</p> : r.answer}
                {a.sources.length > 0 && <p className="text-sm whitespace-normal text-muted">Sources: {a.sources.slice(0, 8).join(' · ')}</p>}
              </div>
            </IssueRow>
          );
        })}</IssueList>
      </Section>
    </>
  );
}

/** Past checks, newest first, with their visibility score. */
export function PastChecks({ runs, onPick }: { runs: AiRun[]; onPick: (i: number) => void }) {
  return (
    <Section title="Past checks">
      <Card className="py-2">
        <ul className="m-0 list-none p-0">{runs.map((r, i) => (
          <li key={r.at + i} className="flex flex-wrap items-center justify-between gap-2.5 border-b border-line py-2.5 last:border-b-0">
            <button type="button" className="cursor-pointer border-0 bg-transparent p-0 text-left font-semibold text-brand [overflow-wrap:anywhere]" onClick={() => onPick(i)}>{r.brand.name}</button>
            <span className="text-sm text-muted">{when(r.at)} · {r.results.length} answers</span>
            <span className="font-head text-[15px] font-bold">{Math.round(summarize(r.results, r.brand, r.competitors).visibility * 100)}%</span>
          </li>
        ))}</ul>
      </Card>
    </Section>
  );
}
