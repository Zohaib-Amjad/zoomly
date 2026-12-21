// Traffic & Market: pure helpers shared by the server (site scans) and the browser (your traffic from Search Console).

export type Tech = { name: string; category: string };
type TechRule = [name: string, category: string, body: RegExp | null, header?: RegExp | null, server?: RegExp];

// Tools a site uses, found from its home page HTML and response headers. Free, no API.
export const TECH: TechRule[] = [
  ['WordPress', 'Website platform', /wp-content\/|wp-includes\/|<meta[^>]+generator[^>]+wordpress/i],
  ['Shopify', 'Website platform', /cdn\.shopify\.com|Shopify\.theme/i],
  ['Wix', 'Website platform', /static\.wixstatic\.com|wix-bolt|_wixCssImports/i, /^x-wix-/i],
  ['Squarespace', 'Website platform', /static1\.squarespace\.com|Static\.SQUARESPACE_CONTEXT/i],
  ['Webflow', 'Website platform', /data-wf-page|assets\.website-files\.com|webflow\.js/i],
  ['Next.js', 'Website platform', /__NEXT_DATA__|\/_next\/static\//i, /^x-nextjs-/i],
  ['Nuxt', 'Website platform', /__NUXT__|\/_nuxt\//i],
  ['Gatsby', 'Website platform', /___gatsby|gatsby-chunk-mapping/i],
  ['Drupal', 'Website platform', /Drupal\.settings|\/sites\/default\/files\//i, /^x-drupal-/i],
  ['Joomla', 'Website platform', /<meta[^>]+generator[^>]+joomla/i],
  ['Ghost', 'Website platform', /<meta[^>]+generator[^>]+ghost/i],
  ['WooCommerce', 'Online store', /woocommerce/i],
  ['Magento', 'Online store', /Mage\.Cookies|\/static\/version\d+\/frontend\//i],
  ['BigCommerce', 'Online store', /cdn\d*\.bigcommerce\.com/i],
  ['Google Analytics', 'Analytics', /googletagmanager\.com\/gtag\/js|google-analytics\.com\/(analytics|ga)\.js|gtag\(\s*['"]config['"]\s*,\s*['"]G-/i],
  ['Google Tag Manager', 'Analytics', /googletagmanager\.com\/gtm\.js|GTM-[A-Z0-9]{4,}/],
  ['Hotjar', 'Analytics', /static\.hotjar\.com|hotjar\.com\/c\/hotjar/i],
  ['Microsoft Clarity', 'Analytics', /clarity\.ms\/tag/i],
  ['Plausible', 'Analytics', /plausible\.io\/js/i],
  ['Meta Pixel', 'Advertising', /connect\.facebook\.net\/[^"']*\/fbevents\.js|fbq\(\s*['"]init/i],
  ['Google Ads', 'Advertising', /googleadservices\.com|gtag\(\s*['"]config['"]\s*,\s*['"]AW-|googlesyndication\.com/i],
  ['LinkedIn Insight', 'Advertising', /snap\.licdn\.com|_linkedin_partner_id/i],
  ['TikTok Pixel', 'Advertising', /analytics\.tiktok\.com/i],
  ['X (Twitter) Pixel', 'Advertising', /static\.ads-twitter\.com/i],
  ['Pinterest Tag', 'Advertising', /s\.pinimg\.com\/ct\/core\.js|pintrk\(/i],
  ['HubSpot', 'Marketing', /js\.hs-scripts\.com|js\.hsforms\.net/i],
  ['Mailchimp', 'Marketing', /chimpstatic\.com|list-manage\.com/i],
  ['Klaviyo', 'Marketing', /static\.klaviyo\.com|klaviyo\.js/i],
  ['Intercom', 'Marketing', /widget\.intercom\.io|intercomSettings/i],
  ['Tidio', 'Marketing', /code\.tidio\.co/i],
  ['Stripe', 'Payments', /js\.stripe\.com/i],
  ['PayPal', 'Payments', /paypal\.com\/sdk\/js|paypalobjects\.com/i],
  ['Cloudflare', 'Hosting', null, /^cf-ray$/i, /cloudflare/i],
  ['Vercel', 'Hosting', null, /^x-vercel-id$/i],
  ['Netlify', 'Hosting', null, /^x-nf-request-id$/i, /netlify/i],
];

/** headers: plain object of lower-case header names to values. */
export function detectTech(html = '', headers: Record<string, string> = {}): Tech[] {
  const names = Object.keys(headers).map((h) => h.toLowerCase());
  const server = String(headers.server || headers.Server || '');
  const found: Tech[] = [];
  for (const [name, category, body, header, serverRe] of TECH) {
    if ((body && body.test(html)) || (header && names.some((h) => header.test(h))) || (serverRe && serverRe.test(server))) found.push({ name, category });
  }
  return found;
}

export type Sitemap = { kind: 'urlset' | 'index' | 'none'; count: number; children: string[] };

/** Count <loc> entries in a sitemap. */
export function parseSitemap(xml = ''): Sitemap {
  const locs = [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)].map((m) => m[1].replace(/&amp;/g, '&'));
  if (/<sitemapindex[\s>]/i.test(xml)) return { kind: 'index', count: 0, children: locs };
  if (/<urlset[\s>]/i.test(xml)) return { kind: 'urlset', count: locs.length, children: [] };
  return { kind: 'none', count: 0, children: [] };
}

export const cleanHost = (s: unknown = ''): string => String(s).trim().toLowerCase().replace(/^[a-z]+:\/\//, '').replace(/^www\./, '').replace(/[/?#].*$/, '').replace(/:\d+$/, '');
export const validHost = (h: string): boolean => /^(?=.{3,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(h);

/** One Search Console row as Zoomly stores it. */
export type GscRow = { key: string; clicks: number; impressions?: number; ctr?: number; position?: number };
export type GscData = {
  site?: string;
  range?: { startDate?: string; endDate?: string };
  dates?: GscRow[];
  queries?: GscRow[];
  pages?: GscRow[];
  countries?: GscRow[];
  devices?: GscRow[];
};
export type Shared<R> = R & { share: number };
export type TrafficSummary = {
  days: number;
  clicks: number;
  impressions: number;
  series: Array<{ date: string; clicks: number; impressions: number }>;
  change: number | null;
  brandShare: number | null;
  pages: Shared<GscRow>[];
  countries: Shared<GscRow>[];
  devices: Shared<GscRow>[];
};

/**
 * Your traffic from Search Console data, as Zoomly stores it ({dates, queries, pages, countries, devices}).
 * brandWords: words that make a search a "brand" search (your name).
 */
export function trafficSummary(gsc: GscData | null | undefined, brandWords: string[] = []): TrafficSummary {
  const dates = [...(gsc?.dates || [])].sort((a, b) => a.key.localeCompare(b.key));
  const sum = (rows: GscRow[], k: 'clicks' | 'impressions') => rows.reduce((s, r) => s + (r[k] || 0), 0);
  const half = Math.floor(dates.length / 2);
  const before = dates.slice(0, half), after = dates.slice(dates.length - half);
  const clicksBefore = sum(before, 'clicks'), clicksAfter = sum(after, 'clicks');
  const words = brandWords.map((w) => w.trim().toLowerCase()).filter((w) => w.length >= 2);
  const squash = (x: string) => x.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
  // "bean house" and "beanhouse" count as the same brand word
  const isBrand = (q: string) => words.some((w) => squash(q).includes(squash(w)));
  const queries = gsc?.queries || [];
  const brandClicks = sum(queries.filter((q) => isBrand(q.key)), 'clicks');
  const queryClicks = sum(queries, 'clicks');
  const share = (rows: GscRow[]) => { const tot = sum(rows, 'clicks'); return [...rows].sort((a, b) => b.clicks - a.clicks).map((r) => ({ ...r, share: tot ? r.clicks / tot : 0 })); };
  return {
    days: dates.length,
    clicks: sum(dates, 'clicks'),
    impressions: sum(dates, 'impressions'),
    series: dates.map((d) => ({ date: d.key, clicks: d.clicks, impressions: d.impressions as number })),
    // change in clicks, second half of the period against the first half
    change: half && clicksBefore ? (clicksAfter - clicksBefore) / clicksBefore : null,
    brandShare: words.length && queryClicks ? brandClicks / queryClicks : null,
    pages: share(gsc?.pages || []),
    countries: share(gsc?.countries || []),
    devices: share(gsc?.devices || []),
  };
}

/** Share of traffic from monthly visit numbers the user typed in (e.g. from a free traffic checker). */
export function shareOfTraffic<S extends { visits: number }>(sites: S[]): Array<S & { share: number }> {
  const rows = sites.filter((s) => Number.isFinite(s.visits) && s.visits > 0);
  const tot = rows.reduce((s, r) => s + r.visits, 0);
  return rows.map((r) => ({ ...r, share: tot ? r.visits / tot : 0 })).sort((a, b) => b.visits - a.visits);
}

// Country code (ISO 3166 alpha-3 as Search Console gives it) to a readable name, for the common ones.
const COUNTRIES: Record<string, string> = { usa: 'United States', gbr: 'United Kingdom', pak: 'Pakistan', ind: 'India', can: 'Canada', aus: 'Australia', deu: 'Germany', fra: 'France', are: 'UAE', sau: 'Saudi Arabia', nld: 'Netherlands', esp: 'Spain', ita: 'Italy', irl: 'Ireland', nzl: 'New Zealand', sgp: 'Singapore', bgd: 'Bangladesh', phl: 'Philippines', bra: 'Brazil', mex: 'Mexico', zaf: 'South Africa', tur: 'Turkey', swe: 'Sweden', che: 'Switzerland', pol: 'Poland', jpn: 'Japan' };
export const countryName = (c: unknown = ''): string => {
  const k = String(c);
  if (Object.hasOwn(COUNTRIES, k.toLowerCase())) return COUNTRIES[k.toLowerCase()];
  if (k.length === 3) return k.toUpperCase();
  return k.toLowerCase().replace(/(^|[\s-])\p{L}/gu, (m) => m.toUpperCase());
};

/** What the market route returns for each site. */
export type Rank = { rank?: number | null; date?: string; before?: { rank: number; date: string } | null; error?: string };
export type Scan =
  | { ok: true; finalUrl: string; https: boolean; ms: number; title: string; description: string; lang: string; tech: Tech[]; sitemap: { found: boolean; pages: number; more: boolean; files?: number } }
  | { ok: false; error: string };
export type MarketRun = { at: string; sites: Array<{ host: string; rank: Rank; scan: Scan }> };
