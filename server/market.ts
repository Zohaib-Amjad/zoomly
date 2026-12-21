// Traffic & Market, server side: free public signals about a website.
// - Popularity rank from the Tranco list (free, no key; https://tranco-list.eu, about 1 request a second).
// - A scan of the home page: title, platform, analytics and ad tools, and the page count in its sitemap.
import { get } from './crawl.ts';
import { detectTech, parseSitemap, cleanHost, validHost, type MarketRun, type Rank, type Scan } from '../core/market.ts';

const TRANCO = 'https://tranco-list.eu/api/ranks/domain/';
const pick = (re: RegExp, s: string) => (s.match(re)?.[1] || '').replace(/\s+/g, ' ').trim().slice(0, 300);
const decode = (s: string) => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');

/** Only the parts of a fetch Response this module reads, so tests can pass a small fake. */
type RankResponse = { ok: boolean; status: number; json: () => Promise<unknown> };
type RankFetch = (url: string, init?: RequestInit) => Promise<RankResponse>;

const daysBefore = (iso: string, n: number) => new Date(new Date(iso).getTime() - n * 864e5).toISOString().slice(0, 10);

export async function trancoRank(host: string, { fetch: f = fetch as RankFetch, timeoutMs = 8000 }: { fetch?: RankFetch; timeoutMs?: number } = {}): Promise<Rank> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await f(TRANCO + encodeURIComponent(host), { signal: ctrl.signal, headers: { accept: 'application/json' } });
    if (res.status === 429) return { error: 'Rank service busy, try again in a minute' };
    if (!res.ok) return { error: `Rank service answered ${res.status}` };
    const d = (await res.json()) as { ranks?: Array<{ rank: number; date: string }> };
    const ranks = (d.ranks || []).filter((r) => Number.isFinite(r.rank)).sort((a, b) => String(b.date).localeCompare(String(a.date)));
    if (!ranks.length) return { rank: null };
    const old = ranks.find((r) => r.date <= daysBefore(ranks[0].date, 28)) || ranks.at(-1)!;
    return { rank: ranks[0].rank, date: ranks[0].date, before: old !== ranks[0] ? { rank: old.rank, date: old.date } : null };
  } catch (e) {
    return { error: (e as Error).name === 'AbortError' ? 'Rank service timed out' : 'Rank service not reachable' };
  } finally { clearTimeout(timer); }
}

async function sitemapPages(base: string, robotsBody: string) {
  const listed = [...robotsBody.matchAll(/^\s*sitemap\s*:\s*(\S+)/gim)].map((m) => m[1]);
  const first = listed[0] || base + '/sitemap.xml';
  let r = await get(first).catch(() => null);
  if (!r || r.status >= 400) return { found: false, pages: 0, more: false };
  const sm = parseSitemap(r.body);
  if (sm.kind === 'urlset') return { found: true, pages: sm.count, more: false };
  if (sm.kind !== 'index') return { found: false, pages: 0, more: false };
  let pages = 0;
  for (const child of sm.children.slice(0, 5)) {
    r = await get(child).catch(() => null);
    if (r && r.status < 400) pages += parseSitemap(r.body).count;
  }
  return { found: true, pages, more: sm.children.length > 5, files: sm.children.length };
}

/** input: a host ("example.com") or, for local tests, a full base URL. */
export async function scanSite(input: string): Promise<Scan> {
  const base = /^https?:\/\//i.test(input) ? input.replace(/\/+$/, '') : 'https://' + cleanHost(input);
  const home = await get(base + '/');
  if (home.error || home.status >= 400) return { ok: false, error: home.error || `Home page answered ${home.status}` };
  const body = home.body || '';
  const robots = await get(new URL('/robots.txt', home.finalUrl).toString()).catch(() => null);
  const origin = new URL(home.finalUrl).origin;
  const sitemap = await sitemapPages(origin, robots && robots.status < 400 ? robots.body : '');
  return {
    ok: true,
    finalUrl: home.finalUrl,
    https: home.finalUrl.startsWith('https:'),
    ms: home.ms,
    title: decode(pick(/<title[^>]*>([\s\S]*?)<\/title>/i, body)),
    description: decode(pick(/<meta[^>]+name=["']description["'][^>]*content=["']([^"']*)/i, body) || pick(/<meta[^>]+content=["']([^"']*)["'][^>]*name=["']description["']/i, body)),
    lang: pick(/<html[^>]+lang=["']([^"']+)/i, body),
    tech: detectTech(body, home.headers || {}),
    sitemap,
  };
}

const scanError = (e: unknown): Scan => {
  const err = e as Error & { cause?: { code?: string } };
  return { ok: false, error: /fetch failed|ENOTFOUND|EAI_AGAIN/.test(String(err?.message) + (err?.cause?.code || '')) ? 'Could not open the site' : err?.message || 'Scan failed' };
};

/** sites: up to 6 hosts. Ranks are asked one at a time (the rank service allows ~1 a second); scans run alongside. */
export async function marketSnapshot(sites: unknown[], { fetch: f = fetch as RankFetch, gapMs = 1100 }: { fetch?: RankFetch; gapMs?: number } = {}): Promise<MarketRun> {
  const hosts = [...new Set(sites.map(cleanHost))].filter(validHost).slice(0, 6);
  if (!hosts.length) throw new Error('Add at least one website, like example.com');
  const scans = Promise.all(hosts.map((h) => scanSite(h).catch(scanError)));
  const ranks: Rank[] = [];
  for (const [i, h] of hosts.entries()) {
    if (i) await new Promise((r) => setTimeout(r, gapMs));
    ranks.push(await trancoRank(h, { fetch: f }));
  }
  const done = await scans;
  return { at: new Date().toISOString(), sites: hosts.map((host, i) => ({ host, rank: ranks[i], scan: done[i] })) };
}
