// PR toolkit, server side: brand mentions from free news sources (no keys).
// GDELT DOC 2.0 API: https://blog.gdeltproject.org/gdelt-doc-2-0-api-debuts/  (asks for about one request every 5 seconds)
// Google News search RSS feed.
import { parseGdelt, parseRss, cleanMentions, type Mention, type NameMentions } from '../core/pr.ts';

type FetchLike = (url: string, init?: RequestInit) => Promise<{ ok: boolean; status?: number; text: () => Promise<string> }>;

const UA = 'Mozilla/5.0 (compatible; ZoomlyBot/0.1; +https://github.com/)';
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function getText(url: string, f: FetchLike, ms = 15000): Promise<string> {
  const res = await f(url, { headers: { 'user-agent': UA, accept: '*/*' }, signal: AbortSignal.timeout(ms) });
  if (!res.ok) throw new Error(res.status === 429 ? 'is busy right now, try again in a minute' : `answered ${res.status}`);
  return res.text();
}

export async function gdelt(name: string, { days = 30, fetch: f = fetch as FetchLike }: { days?: number; fetch?: FetchLike } = {}): Promise<Mention[]> {
  const q = `"${name.replace(/"/g, '')}"`;
  const url = `https://api.gdeltproject.org/api/v2/doc/doc?query=${encodeURIComponent(q)}&mode=ArtList&format=json&maxrecords=75&sort=DateDesc&timespan=${Math.min(Math.max(days, 1), 90)}d`;
  const t = await getText(url, f);
  if (!t.trim().startsWith('{')) throw new Error(t.slice(0, 120) || 'empty answer');
  return parseGdelt(JSON.parse(t));
}

export async function googleNews(name: string, { days = 30, lang = 'en', country = 'US', fetch: f = fetch as FetchLike }: { days?: number; lang?: string; country?: string; fetch?: FetchLike } = {}): Promise<Mention[]> {
  const q = `"${name.replace(/"/g, '')}" when:${Math.min(Math.max(days, 1), 90)}d`;
  const url = `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=${lang}&gl=${country}&ceid=${country}:${lang}`;
  return parseRss(await getText(url, f));
}

const why = (e: unknown) => { const m = e instanceof Error ? e.message : String(e); return /fetch failed|abort|timeout/i.test(m) ? 'could not be reached' : m; };

// names: ['Your brand', 'Competitor', …] -> [{name, mentions, errors}]
export async function findMentions(names: string[], { days = 30, exclude = [], fetch: f = fetch as FetchLike, gapMs = 5200 }: { days?: number; exclude?: string[]; fetch?: FetchLike; gapMs?: number } = {}): Promise<NameMentions[]> {
  const out: NameMentions[] = [];
  for (const [i, name] of names.entries()) {
    const errors: string[] = [], all: Mention[] = [];
    if (i) await wait(gapMs);
    try { all.push(...(await gdelt(name, { days, fetch: f }))); } catch (e) { errors.push(`GDELT ${why(e)}`); }
    try { all.push(...(await googleNews(name, { days, fetch: f }))); } catch (e) { errors.push(`Google News ${why(e)}`); }
    out.push({ name, mentions: cleanMentions(all, name, exclude).slice(0, 120), errors });
  }
  return out;
}
