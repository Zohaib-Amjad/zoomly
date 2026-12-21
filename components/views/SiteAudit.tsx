'use client';
import { useState, type FormEvent } from 'react';
import { useZoomly } from '../../client/context';
import { download, useStored } from '../../client/store';
import { analyzePage, buildReport, CHECKS, type PageResult, type Report } from '../../core/analyze';
import { fmt, host, toCsv, when } from '../../core/format';
import { Band, Button, Card, Field, Gauge, Grid, Input, Muted, Notice, PageHead, Progress, Row, Section, Select, Stat, TextArea, cx } from '../ui';
import { IssueList } from '../seo/IssueList';

type Progressing = { crawled: number; max: number; url: string };
type AuditLine = { type: 'progress'; crawled: number; queued: number; max: number; url: string } | { type: 'result'; report: Report } | { type: 'error'; error: string };

function csvOf(r: Report): string {
  return toCsv(['url', 'status', 'title', 'words', 'response_ms', 'issues'],
    r.pages.map((p) => [p.url, p.status, p.title, p.words, p.ms, p.issues.map((i) => CHECKS[i]?.label || i).join('; ')]));
}

function CheckChip({ ok, label }: { ok: boolean; label: string }) {
  return <span className={cx('rounded-full px-3 py-1 text-sm font-semibold', ok ? 'bg-white/15 text-white' : 'bg-white text-err')}>{ok ? '\u2713' : '\u2717'} {label}</span>;
}

function PageRows({ pages, filter }: { pages: Report['pages']; filter: string }) {
  const q = filter.toLowerCase();
  const rows = pages.filter((p) => !q || p.url.toLowerCase().includes(q) || (p.title || '').toLowerCase().includes(q));
  if (!rows.length) return <tr><td colSpan={5} className="text-muted">No pages match.</td></tr>;
  return (
    <>
      {rows.slice(0, 300).map((p, i) => (
        <tr key={p.url + i}>
          <td className="max-w-[440px] [overflow-wrap:anywhere]">{p.url}<div className="text-sm text-muted">{p.title || 'No title'}</div></td>
          <td className={cx('num', (p.status >= 400 || !p.status) && 'text-err')}>{p.status || '-'}</td>
          <td className="num">{fmt(p.words)}</td>
          <td className="num">{fmt(p.ms)} ms</td>
          <td className="num">{p.issues.length}</td>
        </tr>
      ))}
    </>
  );
}

function ReportView({ r }: { r: Report }) {
  const { demo } = useZoomly();
  const [filter, setFilter] = useState('');
  const [csvMsg, setCsvMsg] = useState('');
  const csv = async () => {
    const text = csvOf(r);
    if (demo) {
      try { await navigator.clipboard.writeText(text); setCsvMsg('Copied'); } catch { setCsvMsg('Copy blocked here'); }
      return;
    }
    download(`zoomly-${host(r.start)}.csv`, text);
  };
  return (
    <>
      <div className="mt-1">
        <Band aside={<Gauge score={r.health} size={160} onDark />}>
          <h2>{host(r.start)}</h2>
          <p className="mt-0 mb-4">
            {fmt(r.pagesCrawled)} pages checked {when(r.at)}, average response {fmt(r.avgMs)} ms
            {r.notCrawled ? `. ${fmt(r.notCrawled)} more pages were found but not checked; raise the page limit to include them` : ''}.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <CheckChip ok={r.https} label="HTTPS" /><CheckChip ok={r.robots} label="robots.txt" /><CheckChip ok={r.sitemap} label="XML sitemap" />
          </div>
        </Band>
      </div>
      <Grid cols={3}>
        <Stat value={fmt(r.counts.error)} label="Errors to fix first" tone="err" />
        <Stat value={fmt(r.counts.warning)} label="Warnings" tone="warn" />
        <Stat value={fmt(r.counts.notice)} label="Notices" tone="note" />
      </Grid>
      <Section title="Issues" aside={<Button kind="ghost" onClick={csv}>{csvMsg || (demo ? 'Copy pages as CSV' : 'Download pages CSV')}</Button>}>
        <IssueList issues={r.issues} />
      </Section>
      <Section title="Pages" aside={<Input type="search" className="min-h-11 w-[min(320px,100%)] rounded-[10px]" placeholder="Filter pages" aria-label="Filter pages" value={filter} onChange={(e) => setFilter(e.target.value)} />}>
        <div className="overflow-x-auto">
          <table>
            <thead><tr><th scope="col">Page</th><th scope="col" className="num">Status</th><th scope="col" className="num">Words</th><th scope="col" className="num">Time</th><th scope="col" className="num">Issues</th></tr></thead>
            <tbody><PageRows pages={r.pages} filter={filter} /></tbody>
          </table>
        </div>
      </Section>
    </>
  );
}

/** Checks one page from pasted HTML, in the browser (works in the preview too). */
function PasteChecker() {
  const [url, setUrl] = useState('');
  const [html, setHtml] = useState('');
  const [out, setOut] = useState<{ page: PageResult; rep: Report } | { error: string } | null>(null);
  const check = (e: FormEvent) => {
    e.preventDefault();
    let u = url.trim() || 'https://example.com/';
    if (!/^https?:\/\//i.test(u)) u = 'https://' + u;
    try { new URL(u); } catch { setOut({ error: 'That page address doesn\u2019t look right.' }); return; }
    if (!html.trim()) { setOut({ error: 'Paste the page\u2019s HTML first.' }); return; }
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const page = analyzePage(doc, { url: u, status: 200, ms: 0, bytes: new Blob([html]).size });
    const rep = buildReport([page], { start: u, https: u.startsWith('https:'), robots: true, sitemap: true });
    setOut({ page, rep });
  };
  return (
    <Section title="Check one page from its HTML">
      <Muted small>Open a page, choose View source, copy everything and paste it here. Handy for pages behind a login or not live yet.</Muted>
      <form onSubmit={check} className="grid gap-2.5">
        <Field label="Page address">{(id) => <Input id={id} type="text" inputMode="url" placeholder="https://yourwebsite.com/about" value={url} onChange={(e) => setUrl(e.target.value)} />}</Field>
        <Field label="Page HTML">{(id) => <TextArea id={id} mono placeholder="<!DOCTYPE html> …" value={html} onChange={(e) => setHtml(e.target.value)} />}</Field>
        <div><Button kind="ghost" type="submit">Check this page</Button></div>
      </form>
      <div aria-live="polite">
        {out && 'error' in out && <Notice tone="err" className="mt-3">{out.error}</Notice>}
        {out && 'page' in out && (
          <>
            <Row className="my-3.5">
              <Gauge score={out.rep.health} size={110} />
              <div>
                <h3>{out.page.title || 'No title'}</h3>
                <p className="m-0 text-sm text-muted">{fmt(out.page.words)} words · {out.page.images ?? 0} images · {out.page.internalLinks.length} internal links · {out.page.externalLinks} external links</p>
              </div>
            </Row>
            <IssueList issues={out.rep.issues} />
          </>
        )}
      </div>
    </Section>
  );
}

export default function SiteAudit() {
  const { demo } = useZoomly();
  const [report, setReport] = useStored<Report | null>('lastReport', null);
  const [history, setHistory] = useStored<Report[]>('history', []);
  const [lastUrl, setLastUrl] = useStored<string>('lastUrl', '');
  const [lastMax, setLastMax] = useStored<number>('lastMax', 25);
  const [url, setUrl] = useState(lastUrl);
  const [max, setMax] = useState(lastMax);
  const [running, setRunning] = useState<Progressing | null>(null);
  const [error, setError] = useState('');
  const [warn, setWarn] = useState('');

  const save = (r: Report) => {
    setReport(r);
    setHistory((h) => [r, ...h.filter((x) => x.at !== r.at)].slice(0, 12));
  };

  const run = async (target: string, maxPages: number) => {
    setError(''); setWarn('');
    if (demo) {
      setWarn(`This preview can\u2019t reach ${target}, because the page has no server behind it. Full-site audits run in the deployed app. Use the page checker below in the meantime.`);
      return;
    }
    setRunning({ crawled: 0, max: maxPages, url: '' });
    try {
      const res = await fetch('api/audit', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ url: target, maxPages }) });
      if (!res.ok || !res.body) {
        const j = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(j?.error || 'The audit service did not answer');
      }
      const reader = res.body.getReader(), dec = new TextDecoder();
      let buf = '', done = false, result: Report | null = null;
      while (!done) {
        const chunk = await reader.read(); done = chunk.done;
        buf += dec.decode(chunk.value || new Uint8Array(), { stream: !done });
        let i;
        while ((i = buf.indexOf('\n')) >= 0) {
          const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
          if (!line) continue;
          const m = JSON.parse(line) as AuditLine;
          if (m.type === 'progress') setRunning({ crawled: m.crawled, max: m.max, url: m.url });
          else if (m.type === 'result') result = m.report;
          else if (m.type === 'error') throw new Error(m.error);
        }
      }
      if (!result) throw new Error('The audit stopped before it finished');
      save(result);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setRunning(null);
    }
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const u = url.trim();
    if (!u) return;
    setLastUrl(u); setLastMax(max);
    if (!running) run(u, max);
  };

  return (
    <>
      <PageHead title="Site Audit" lede="Zoomly crawls your site like a search engine and checks each page for the problems that cost rankings: broken pages, missing titles, slow responses, mobile and indexing issues." />
      {demo && <Notice>This preview can{'\u2019'}t crawl live sites, because the page has no server behind it. Full-site audits run in the deployed app. The page checker further down works here on any page you paste.</Notice>}
      <form onSubmit={submit} className="mb-5 flex flex-wrap gap-2.5">
        <label htmlFor="auditUrl" className="sr-only">Website address</label>
        <Input id="auditUrl" type="text" inputMode="url" autoComplete="url" placeholder="yourwebsite.com" required className="flex-[1_1_260px] w-auto" value={url} onChange={(e) => setUrl(e.target.value)} />
        <Select aria-label="Pages to crawl" className="w-auto" value={max} onChange={(e) => setMax(Number(e.target.value))}>
          {[10, 25, 50, 100].map((n) => <option key={n} value={n}>{n} pages</option>)}
        </Select>
        <Button type="submit" disabled={!!running}>{running ? 'Auditing…' : 'Start audit'}</Button>
      </form>
      <div aria-live="polite">
        {warn && <Notice tone="warn">{warn}</Notice>}
        {error && <Notice tone="err">{error}</Notice>}
        {running && (
          <Card soft className="mb-4">
            <b>{running.crawled ? `Checked ${running.crawled} of up to ${running.max} pages` : 'Starting…'}</b>
            <Progress value={Math.min(1, running.crawled / running.max)} label="Audit progress" />
            <div className="text-sm text-muted [overflow-wrap:anywhere]">{running.url}</div>
          </Card>
        )}
      </div>
      {report ? <ReportView key={report.at} r={report} /> : <Muted>No audit yet. Enter your website above to start.</Muted>}
      <PasteChecker />
      {history.length > 0 && (
        <Section title="Past audits">
          <ul className="m-0 list-none p-0">
            {history.map((h) => (
              <li key={h.at} className="flex justify-between gap-2.5 border-b border-line py-2.5">
                <button type="button" className="cursor-pointer border-0 bg-transparent p-0 text-left font-semibold text-brand [overflow-wrap:anywhere]"
                  onClick={() => { setReport(h); window.scrollTo(0, 0); }}>{host(h.start)}</button>
                <span className="text-sm text-muted">{when(h.at)}</span>
                <span className="font-head text-[15px] font-bold">{h.health}</span>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </>
  );
}
