// Search Console data in the browser: totals, and reading Google's Performance export (CSV or ZIP).
import { host } from '../../core/format';

export type GscRow = { key: string; clicks: number; impressions: number; ctr: number; position: number };
/** Saved under the `gsc` key, from the live API (source 'live') or an imported export (source 'import'). */
export type GscData = {
  site: string; range?: { startDate: string; endDate: string }; source: 'live' | 'import';
  dates: GscRow[]; queries: GscRow[]; pages: GscRow[]; countries: GscRow[]; devices: GscRow[];
};
export type GscKind = 'dates' | 'queries' | 'pages' | 'countries' | 'devices';

export function gscTotals(d: GscData | null | undefined) {
  const rows = d?.dates || [];
  const clicks = rows.reduce((s, r) => s + r.clicks, 0), impressions = rows.reduce((s, r) => s + r.impressions, 0);
  const posW = rows.reduce((s, r) => s + r.position * r.impressions, 0);
  return { clicks, impressions, ctr: impressions ? clicks / impressions : 0, position: impressions ? posW / impressions : 0 };
}

// CSV parsing for Search Console exports (Chart/Dates, Queries, Pages, Countries, Devices)
export function parseCsv(text: string): string[][] {
  const rows: string[][] = []; let row: string[] = [], cur = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(cur); cur = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cur); rows.push(row); row = []; cur = ''; }
    else cur += c;
  }
  if (cur || row.length) { row.push(cur); rows.push(row); }
  return rows.filter((r) => r.some((v) => v.trim()));
}

const num = (v: unknown): number => { const s = String(v || '').replace(/[%\s,]/g, ''); const n = parseFloat(s); return isNaN(n) ? 0 : String(v).includes('%') ? n / 100 : n; };

export function gscRows(text: string): GscRow[] {
  const rows = parseCsv(text.replace(/^\uFEFF/, ''));
  return rows.slice(1).map((r) => ({ key: r[0], clicks: num(r[1]), impressions: num(r[2]), ctr: num(r[3]), position: num(r[4]) }));
}

export function kindOf(name: string, header: string): GscKind | null {
  const n = name.toLowerCase(), h = (header || '').toLowerCase();
  if (/chart|dates/.test(n) || /^"?date/.test(h)) return 'dates';
  if (/quer/.test(n) || /quer/.test(h)) return 'queries';
  if (/page/.test(n) || /page/.test(h)) return 'pages';
  if (/countr/.test(n) || /countr/.test(h)) return 'countries';
  if (/device/.test(n) || /device/.test(h)) return 'devices';
  return null;
}

/** Builds the saved shape from [fileName, csvText] pairs. Throws when no Search Console data is found. */
export function fromCsvFiles(texts: Array<[string, string]>): GscData {
  const d: GscData = { site: '', source: 'import', dates: [], queries: [], pages: [], countries: [], devices: [] };
  for (const [name, text] of texts) {
    const k = kindOf(name, text.split(/\r?\n/)[0]);
    if (k) d[k] = gscRows(text);
  }
  if (!d.dates.length && !d.queries.length && !d.pages.length) throw new Error('No Search Console data found in that file. Use Performance > Export > Download CSV.');
  d.dates.sort((a, b) => a.key.localeCompare(b.key));
  if (!d.dates.length) {
    const sum = (k: 'clicks' | 'impressions') => d.queries.reduce((s, r) => s + r[k], 0);
    d.dates = [{ key: 'total', clicks: sum('clicks'), impressions: sum('impressions'), ctr: 0, position: d.queries.reduce((s, r) => s + r.position * r.impressions, 0) / Math.max(1, sum('impressions')) }];
  }
  d.range = { startDate: d.dates[0].key, endDate: d.dates[d.dates.length - 1].key };
  d.site = d.pages[0] ? host(d.pages[0].key) : 'Imported file';
  return d;
}

// JSZip is loaded from cdnjs the first time a ZIP is dropped, as in v0.1 (no npm dependency).
type ZipEntry = { name: string; dir: boolean; async: (type: 'string') => Promise<string> };
type JSZipLike = { loadAsync: (f: Blob) => Promise<{ files: Record<string, ZipEntry> }> };
const zipGlobal = () => (globalThis as { JSZip?: JSZipLike }).JSZip;
const JSZIP_URL = 'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js';

async function loadJsZip(): Promise<JSZipLike> {
  if (!zipGlobal()) {
    await new Promise<void>((ok, no) => {
      const s = document.createElement('script');
      s.src = JSZIP_URL;
      s.onload = () => ok();
      s.onerror = () => no(new Error('Could not load the ZIP reader'));
      document.head.appendChild(s);
    });
  }
  const zip = zipGlobal();
  if (!zip) throw new Error('Could not load the ZIP reader');
  return zip;
}

/** Reads dropped CSV files and Search Console ZIP exports. */
export async function importFiles(files: File[]): Promise<GscData> {
  const texts: Array<[string, string]> = [];
  for (const f of files) {
    if (/\.zip$/i.test(f.name)) {
      const zip = await (await loadJsZip()).loadAsync(f);
      for (const e of Object.values(zip.files)) if (!e.dir && /\.csv$/i.test(e.name)) texts.push([e.name, await e.async('string')]);
    } else texts.push([f.name, await f.text()]);
  }
  return fromCsvFiles(texts);
}
