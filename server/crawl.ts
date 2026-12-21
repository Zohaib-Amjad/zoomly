// Zoomly site crawler (Node). Fetches pages on one site, analyzes each with
// the shared analyzer, and builds a report.
import { parseHTML } from 'linkedom';
import dns from 'node:dns/promises';
import net from 'node:net';
import { analyzePage, buildReport, normalizeUrl, sameSite, type PageResult, type Report } from '../core/analyze.ts';

const UA = 'ZoomlyBot/0.1 (site audit; +https://zoomly.app/bot)';
// Read once when the module loads, as before: tests and local runs set it before importing.
const ALLOW_PRIVATE = process.env.ZOOMLY_ALLOW_PRIVATE === '1';

export type Fetched = {
  status: number; type: string; body: string; bytes: number; ms: number; finalUrl: string;
  redirectStatus?: number; headers?: Record<string, string>; error?: string;
};
export type Progress = { crawled: number; queued: number; max: number; url: string };
export type AuditOptions = { maxPages?: number; concurrency?: number; onProgress?: (p: Progress) => void };

function isPrivateIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number);
    return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127);
  }
  const v = ip.toLowerCase();
  return v === '::1' || v === '::' || v.startsWith('fc') || v.startsWith('fd') || v.startsWith('fe80') || v.startsWith('::ffff:127.') || v.startsWith('::ffff:10.') || v.startsWith('::ffff:192.168.');
}

// Block requests to the server's own network (SSRF), unless explicitly allowed for local testing.
async function assertPublic(url: string): Promise<void> {
  if (ALLOW_PRIVATE) return;
  const host = new URL(url).hostname.replace(/^\[|\]$/g, '');
  if (host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) throw new Error('Private addresses cannot be audited');
  const addrs = net.isIP(host) ? [{ address: host }] : await dns.lookup(host, { all: true });
  if (addrs.some((a) => isPrivateIp(a.address))) throw new Error('Private addresses cannot be audited');
}

export async function get(url: string, timeoutMs = 10000): Promise<Fetched> {
  const t0 = Date.now();
  let current = url, redirectStatus = 0;
  // follow redirects by hand so every hop is checked against private addresses
  for (let hop = 0; hop < 6; hop++) {
    await assertPublic(current);
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(current, { redirect: 'manual', signal: ctrl.signal, headers: { 'user-agent': UA, accept: 'text/html,application/xhtml+xml,*/*;q=0.8' } });
      const location = res.headers.get('location');
      if (res.status >= 300 && res.status < 400 && location) {
        redirectStatus ||= res.status;
        current = new URL(location, current).toString();
        await res.body?.cancel();
        continue;
      }
      const type = res.headers.get('content-type') || '';
      const buf = await res.arrayBuffer();
      const bytes = buf.byteLength;
      const body = /html|xml|text/.test(type) && bytes < 5 * 1024 * 1024 ? new TextDecoder().decode(buf) : '';
      return { status: res.status, type, body, bytes, ms: Date.now() - t0, finalUrl: current, redirectStatus, headers: Object.fromEntries(res.headers) };
    } finally { clearTimeout(timer); }
  }
  return { status: 310, type: '', body: '', bytes: 0, ms: Date.now() - t0, finalUrl: current, error: 'Too many redirects' };
}

function parseRobots(txt: string): { disallow: string[]; sitemaps: string[] } {
  // Disallow rules that apply to * or ZoomlyBot
  const rules: string[] = []; const sitemaps: string[] = [];
  let applies = false, sawAgent = false;
  for (const raw of txt.split(/\r?\n/)) {
    const line = raw.replace(/#.*/, '').trim();
    const m = line.match(/^([a-z-]+)\s*:\s*(.*)$/i);
    if (!m) continue;
    const key = m[1].toLowerCase(), val = m[2].trim();
    if (key === 'sitemap') { sitemaps.push(val); continue; }
    if (key === 'user-agent') {
      if (!sawAgent) applies = false;
      sawAgent = true;
      if (val === '*' || /zoomlybot/i.test(val)) applies = true;
    } else {
      sawAgent = false;
      if (applies && key === 'disallow' && val) rules.push(val);
    }
  }
  return { disallow: rules, sitemaps };
}

const blocked = (url: string, rules: string[]) => {
  const p = new URL(url).pathname;
  return rules.some((r) => p.startsWith(r.replace(/\*.*$/, '')));
};

const emptyPage = (url: string, requested: string, status: number, ms: number, bytes: number, issues: PageResult['issues'], extra: Partial<PageResult> = {}): PageResult =>
  ({ url, requested, status, ms, bytes, title: '', desc: '', h1: '', words: 0, internalLinks: [], externalLinks: 0, ...extra, issues });

export async function auditSite(input: unknown, { maxPages: maxIn = 25, concurrency = 4, onProgress }: AuditOptions = {}): Promise<Report> {
  let raw = String(input || '').trim();
  if (!/^https?:\/\//i.test(raw)) raw = 'https://' + raw;
  const start = normalizeUrl(raw);
  if (!start) throw new Error('Please enter a valid website address');
  const maxPages = Math.max(1, Math.min(Number(maxIn) || 25, 200));

  let first: Awaited<ReturnType<typeof get>>;
  try {
    first = await get(start);
  } catch (e) {
    const msg = e instanceof Error ? e.message : '';
    // Keep our own clear messages (private address, timeout); turn low-level network errors into plain words.
    if (msg && !/^fetch failed$|ECONN|ENOTFOUND|EAI_AGAIN|socket|network/i.test(msg)) throw e;
    throw new Error(`Could not open ${new URL(start).hostname}. Check the address and that the site is online.`);
  }
  const origin = new URL(first.finalUrl).origin;
  const host = new URL(first.finalUrl).hostname;

  const robotsRes = await get(origin + '/robots.txt', 6000).catch(() => null);
  const robotsOk = !!robotsRes && robotsRes.status === 200 && /user-agent|disallow|sitemap/i.test(robotsRes.body);
  const robots = robotsOk && robotsRes ? parseRobots(robotsRes.body) : { disallow: [], sitemaps: [] };
  const smUrl = robots.sitemaps[0] || origin + '/sitemap.xml';
  const smRes = await get(smUrl, 6000).catch(() => null);
  const sitemapOk = !!(smRes && smRes.status === 200 && /<(urlset|sitemapindex)/i.test(smRes.body));
  const sitemapUrls = sitemapOk && smRes ? [...smRes.body.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)].map((m) => m[1]).filter((u) => !/\.xml(\?|$)/i.test(u)) : [];

  const seen = new Set<string>(); const queue: string[] = [];
  const enqueue = (u: string) => {
    const n = normalizeUrl(u);
    if (!n || seen.has(n)) return;
    const h = new URL(n).hostname;
    if (!sameSite(h, host)) return;
    if (/\.(jpe?g|png|gif|webp|svg|pdf|zip|mp4|mp3|css|js|ico|woff2?)(\?|$)/i.test(n)) return;
    if (blocked(n, robots.disallow)) return;
    seen.add(n); queue.push(n);
  };

  const pages: PageResult[] = [];
  const crawledFinal = new Set<string>();
  const handle = (url: string, r: Fetched) => {
    if (crawledFinal.has(r.finalUrl) && r.finalUrl === url) return; // same page reached twice
    if (r.finalUrl !== url && crawledFinal.has(r.finalUrl)) {
      // redirect to a page we already have: record the redirect only
      pages.push(emptyPage(url, url, r.redirectStatus || 301, r.ms, 0, [{ id: 'redirect', detail: `\u2192 ${r.finalUrl}` }], { redirect: true }));
      onProgress?.({ crawled: pages.length, queued: queue.length, max: maxPages, url });
      return;
    }
    crawledFinal.add(r.finalUrl);
    if (r.body && /html/i.test(r.type || 'text/html')) {
      const { document } = parseHTML(r.body);
      const p = analyzePage(document as unknown as Document, { url, status: r.status, ms: r.ms, bytes: r.bytes, finalUrl: r.finalUrl });
      pages.push(p);
      p.internalLinks.forEach(enqueue);
    } else {
      pages.push(emptyPage(r.finalUrl, url, r.status, r.ms, r.bytes, r.status >= 400 ? [{ id: 'http_error', detail: String(r.status) }] : []));
    }
    onProgress?.({ crawled: pages.length, queued: queue.length, max: maxPages, url });
  };

  seen.add(start);
  if (first.finalUrl !== start) seen.add(first.finalUrl);
  handle(start, first);
  sitemapUrls.slice(0, maxPages * 2).forEach(enqueue);

  while (queue.length && pages.length < maxPages) {
    const batch = queue.splice(0, Math.min(concurrency, maxPages - pages.length));
    const results = await Promise.all(batch.map((u) => get(u).then((r): [string, Fetched] => [u, r]).catch((e: Error): [string, Fetched] => [u, { status: 0, type: '', body: '', bytes: 0, ms: 0, finalUrl: u, error: e.message }])));
    for (const [u, r] of results) {
      if (r.status === 0) {
        pages.push(emptyPage(u, u, 0, 0, 0, [{ id: 'http_error', detail: r.error || 'No response' }]));
        onProgress?.({ crawled: pages.length, queued: queue.length, max: maxPages, url: u });
      } else handle(u, r);
    }
  }

  const report = buildReport(pages, { start: first.finalUrl, https: first.finalUrl.startsWith('https:'), robots: robotsOk, sitemap: sitemapOk });
  report.notCrawled = queue.length;
  return report;
}
