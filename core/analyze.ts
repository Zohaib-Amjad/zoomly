// Zoomly page analyzer. Pure functions over a DOM Document, so the same code
// runs in the browser (DOMParser) and in Node (linkedom).

export type Severity = 'error' | 'warning' | 'notice';
type Check = { sev: Severity; label: string; fix: string };

export const CHECKS = {
  http_error:        { sev: 'error',   label: 'Page returns an error status (4xx/5xx)', fix: 'Fix or remove links to this page, or restore it.' },
  broken_link:       { sev: 'error',   label: 'Internal links point to broken pages', fix: 'Update or remove these links.' },
  title_missing:     { sev: 'error',   label: 'Title tag missing or empty', fix: 'Add a unique <title> of 30 to 60 characters.' },
  title_duplicate:   { sev: 'error',   label: 'Duplicate title tags', fix: 'Give each page its own title.' },
  h1_missing:        { sev: 'warning', label: 'No H1 heading', fix: 'Add one H1 that says what the page is about.' },
  noindex:           { sev: 'warning', label: 'Page is blocked from Google (noindex)', fix: 'Remove noindex if this page should appear in search.' },
  desc_missing:      { sev: 'warning', label: 'Meta description missing', fix: 'Add a 70 to 160 character description.' },
  desc_duplicate:    { sev: 'warning', label: 'Duplicate meta descriptions', fix: 'Write a separate description for each page.' },
  title_long:        { sev: 'warning', label: 'Title too long (over 60 characters)', fix: 'Shorten it so Google does not cut it off.' },
  title_short:       { sev: 'notice',  label: 'Title too short (under 30 characters)', fix: 'Add the main keyword and brand.' },
  desc_long:         { sev: 'notice',  label: 'Meta description over 160 characters', fix: 'Shorten it to about 155 characters.' },
  desc_short:        { sev: 'notice',  label: 'Meta description under 70 characters', fix: 'Expand it to describe the page.' },
  img_alt:           { sev: 'warning', label: 'Images without alt text', fix: 'Describe each meaningful image in its alt attribute.' },
  thin_content:      { sev: 'warning', label: 'Low word count (under 250 words)', fix: 'Add useful text, or merge thin pages.' },
  viewport_missing:  { sev: 'error',   label: 'No mobile viewport tag', fix: 'Add <meta name="viewport" content="width=device-width, initial-scale=1">.' },
  mixed_content:     { sev: 'error',   label: 'HTTPS page loads HTTP files', fix: 'Load every image, script and stylesheet over https.' },
  multiple_h1:       { sev: 'notice',  label: 'More than one H1', fix: 'Keep one main H1 per page.' },
  canonical_missing: { sev: 'notice',  label: 'No canonical tag', fix: 'Add <link rel="canonical"> pointing to the preferred URL.' },
  canonical_other:   { sev: 'notice',  label: 'Canonical points to another URL', fix: 'Check this is intended.' },
  lang_missing:      { sev: 'notice',  label: 'No language set on <html>', fix: 'Add lang="en" (or your language) to <html>.' },
  og_missing:        { sev: 'notice',  label: 'No Open Graph tags for sharing', fix: 'Add og:title, og:description and og:image.' },
  schema_missing:    { sev: 'notice',  label: 'No structured data', fix: 'Add JSON-LD schema (Organization, Product, Article...).' },
  slow_page:         { sev: 'warning', label: 'Slow server response (over 1.5 s)', fix: 'Check hosting, caching and page weight.' },
  heavy_html:        { sev: 'notice',  label: 'Large HTML (over 500 KB)', fix: 'Trim inline scripts, styles and markup.' },
  redirect:          { sev: 'notice',  label: 'Internal URL redirects', fix: 'Link straight to the final URL.' },
  not_https:         { sev: 'error',   label: 'Site is not on HTTPS', fix: 'Install an SSL certificate and redirect http to https.' },
  robots_missing:    { sev: 'notice',  label: 'robots.txt not found', fix: 'Add a robots.txt that points to your sitemap.' },
  sitemap_missing:   { sev: 'warning', label: 'XML sitemap not found', fix: 'Publish sitemap.xml and submit it in Search Console.' },
} as const satisfies Record<string, Check>;

export type CheckId = keyof typeof CHECKS;
export type PageIssue = { id: CheckId; detail?: string };

/** One analysed page (or a placeholder row for a redirect, error or non-HTML file). */
export type PageResult = {
  url: string; requested: string; status: number; ms: number; bytes: number;
  title: string; desc: string; h1: string; words: number; images?: number;
  internalLinks: string[]; externalLinks: number;
  canonical?: string | null; noindex?: boolean; redirect?: boolean;
  issues: PageIssue[];
};

export type IssueGroup = { id: CheckId; sev: Severity; label: string; fix: string; site?: boolean; pages: Array<{ url: string; detail: string }> };
export type ReportPage = { url: string; status: number; ms: number; title: string; words: number; h1: string; issues: CheckId[] };
export type Report = {
  start: string; at: string; health: number; counts: Record<Severity, number>;
  pagesCrawled: number; robots: boolean; sitemap: boolean; https: boolean; avgMs: number;
  issues: IssueGroup[]; pages: ReportPage[];
  /** Pages found but not checked because of the page limit (site crawls only). */
  notCrawled?: number;
};

export type PageContext = { url: string; status?: number; ms?: number; bytes?: number; finalUrl?: string };
export type SiteFacts = { start: string; https: boolean; robots: boolean; sitemap: boolean };

const SEV_WEIGHT: Record<Severity, number> = { error: 1, warning: 0.4, notice: 0.05 };

const text = (el: Node | null | undefined): string => (el && el.textContent ? el.textContent.replace(/\s+/g, ' ').trim() : '');

export function sameSite(a: string, b: string): boolean {
  const strip = (h: string) => h.replace(/^www\./, '').toLowerCase();
  return strip(a) === strip(b);
}

export function normalizeUrl(href: string, base?: string): string | null {
  try {
    const u = new URL(href, base);
    if (!/^https?:$/.test(u.protocol)) return null;
    u.hash = '';
    return u.toString();
  } catch { return null; }
}

/** Analyze one HTML page. */
export function analyzePage(doc: Document, ctx: PageContext): PageResult {
  const url = ctx.finalUrl || ctx.url;
  const base = new URL(url);
  const issues: PageIssue[] = [];
  const add = (id: CheckId, detail?: string) => issues.push(detail ? { id, detail } : { id });

  const title = text(doc.querySelector('title'));
  const descEl = doc.querySelector('meta[name="description" i]');
  const desc = descEl ? (descEl.getAttribute('content') || '').trim() : '';
  const h1s = [...doc.querySelectorAll('h1')];
  const robotsEl = doc.querySelector('meta[name="robots" i]');
  const robots = robotsEl ? (robotsEl.getAttribute('content') || '').toLowerCase() : '';
  const canonEl = doc.querySelector('link[rel="canonical" i]');
  const canonical = canonEl ? normalizeUrl(canonEl.getAttribute('href') || '', url) : null;
  const html = doc.documentElement;
  const body = doc.body;

  // Word count from visible-ish text
  let words = 0;
  if (body) {
    const clone = body.cloneNode(true) as HTMLElement;
    clone.querySelectorAll('script,style,noscript,template,svg').forEach((n) => n.remove());
    const t = text(clone);
    words = t ? t.split(' ').filter((w) => /[\p{L}\p{N}]/u.test(w)).length : 0;
  }

  const imgs = [...doc.querySelectorAll('img')];
  const noAlt = imgs.filter((i) => !i.hasAttribute('alt') || (!(i.getAttribute('alt') || '').trim() && i.getAttribute('role') !== 'presentation'));

  const links: { internal: string[]; external: Array<{ href: string; nofollow: boolean }> } = { internal: [], external: [] };
  for (const a of doc.querySelectorAll('a[href]')) {
    const href = normalizeUrl(a.getAttribute('href') || '', url);
    if (!href) continue;
    const rel = (a.getAttribute('rel') || '').toLowerCase();
    if (sameSite(new URL(href).hostname, base.hostname)) links.internal.push(href);
    else links.external.push({ href, nofollow: rel.includes('nofollow') });
  }

  const status = ctx.status || 200;
  const ms = ctx.ms || 0, bytes = ctx.bytes || 0;
  if (status >= 400) add('http_error', String(status));
  if (!title) add('title_missing');
  else if (title.length > 60) add('title_long', `${title.length} chars`);
  else if (title.length < 30) add('title_short', `${title.length} chars`);
  if (!desc) add('desc_missing');
  else if (desc.length > 160) add('desc_long', `${desc.length} chars`);
  else if (desc.length < 70) add('desc_short', `${desc.length} chars`);
  if (h1s.length === 0) add('h1_missing');
  else if (h1s.length > 1) add('multiple_h1', `${h1s.length} H1s`);
  if (robots.includes('noindex')) add('noindex');
  if (!doc.querySelector('meta[name="viewport" i]')) add('viewport_missing');
  if (!html || !(html.getAttribute('lang') || '').trim()) add('lang_missing');
  if (noAlt.length) add('img_alt', `${noAlt.length} of ${imgs.length} images`);
  if (status < 400 && words < 250) add('thin_content', `${words} words`);
  if (!canonical) add('canonical_missing');
  else if (canonical.replace(/\/$/, '') !== url.replace(/\/$/, '')) add('canonical_other', canonical);
  if (!doc.querySelector('meta[property="og:title" i]') || !doc.querySelector('meta[property="og:image" i]')) add('og_missing');
  if (!doc.querySelector('script[type="application/ld+json" i]')) add('schema_missing');
  if (base.protocol === 'https:') {
    const httpRes = [...doc.querySelectorAll('img[src],script[src],link[rel~="stylesheet" i][href],iframe[src],source[src]')]
      .map((e) => e.getAttribute('src') || e.getAttribute('href'))
      .filter((s) => /^http:\/\//i.test(s || ''));
    if (httpRes.length) add('mixed_content', `${httpRes.length} files`);
  }
  if (ms > 1500) add('slow_page', `${(ms / 1000).toFixed(1)} s`);
  if (bytes > 500 * 1024) add('heavy_html', `${Math.round(bytes / 1024)} KB`);
  if (ctx.finalUrl && ctx.url !== ctx.finalUrl) add('redirect', `\u2192 ${ctx.finalUrl}`);

  return {
    url, requested: ctx.url, status, ms, bytes,
    title, desc, h1: text(h1s[0]), words, images: imgs.length,
    internalLinks: [...new Set(links.internal)], externalLinks: links.external.length,
    canonical, noindex: robots.includes('noindex'), issues,
  };
}

/** Combine pages + site-level facts into a report. Adds duplicate and broken-link issues to the pages. */
export function buildReport(pages: PageResult[], site: SiteFacts): Report {
  // duplicates
  const byTitle: Record<string, PageResult[]> = {}, byDesc: Record<string, PageResult[]> = {};
  for (const p of pages) {
    if (p.status >= 400) continue;
    if (p.title) (byTitle[p.title] ||= []).push(p);
    if (p.desc) (byDesc[p.desc] ||= []).push(p);
  }
  for (const group of Object.values(byTitle)) if (group.length > 1) group.forEach((p) => p.issues.push({ id: 'title_duplicate', detail: `${group.length} pages` }));
  for (const group of Object.values(byDesc)) if (group.length > 1) group.forEach((p) => p.issues.push({ id: 'desc_duplicate', detail: `${group.length} pages` }));

  // broken internal links: link sources that point at crawled pages with status >= 400
  const statusOf: Record<string, number> = {};
  for (const p of pages) { statusOf[p.requested] = p.status; statusOf[p.url] = p.status; }
  for (const p of pages) {
    const bad = p.internalLinks.filter((l) => statusOf[l] >= 400);
    if (bad.length) p.issues.push({ id: 'broken_link', detail: bad.slice(0, 5).join(', ') + (bad.length > 5 ? ` +${bad.length - 5} more` : '') });
  }

  const siteIssues: PageIssue[] = [];
  if (!site.https) siteIssues.push({ id: 'not_https' });
  if (!site.robots) siteIssues.push({ id: 'robots_missing' });
  if (!site.sitemap) siteIssues.push({ id: 'sitemap_missing' });

  // group by check
  const groups: Partial<Record<CheckId, IssueGroup>> = {};
  for (const p of pages) for (const i of p.issues) {
    (groups[i.id] ||= { id: i.id, ...CHECKS[i.id], pages: [] }).pages.push({ url: p.url, detail: i.detail || '' });
  }
  for (const i of siteIssues) groups[i.id] = { id: i.id, ...CHECKS[i.id], site: true, pages: [{ url: site.start, detail: 'whole site' }] };
  const all = Object.values(groups) as IssueGroup[];

  const counts: Record<Severity, number> = { error: 0, warning: 0, notice: 0 };
  for (const g of all) counts[g.sev] += g.pages.length;

  // Health: share of "check slots" that pass, weighted by severity.
  const n = Math.max(pages.length, 1);
  let penalty = 0;
  for (const g of all) penalty += SEV_WEIGHT[g.sev] * (g.site ? 1 : Math.min(1, g.pages.length / n)) * (g.sev === 'error' ? 14 : g.sev === 'warning' ? 9 : 4);
  const health = Math.max(0, Math.min(100, Math.round(100 - penalty)));

  const order: Record<Severity, number> = { error: 0, warning: 1, notice: 2 };
  const issues = all.sort((a, b) => order[a.sev] - order[b.sev] || b.pages.length - a.pages.length);

  return {
    start: site.start, at: new Date().toISOString(), health, counts,
    pagesCrawled: pages.length, robots: site.robots, sitemap: site.sitemap, https: site.https,
    avgMs: Math.round(pages.reduce((s, p) => s + p.ms, 0) / n),
    issues,
    pages: pages.map((p) => ({ url: p.url, status: p.status, ms: p.ms, title: p.title, words: p.words, h1: p.h1, issues: p.issues.map((i) => i.id) })),
  };
}
