// Advertising toolkit: pure helpers (browser and server). Works from free sources: Google Keyword Planner
// exports (free Google Ads account), campaign report exports from Google Ads and Meta Ads Manager, the
// Traffic & Market scan, and the public ad libraries from Google and Meta.
import { parseCsv } from './social.ts';

export type Keyword = { keyword: string; volume: number | null; competition: string; index: number | null; bidLow: number | null; bidHigh: number | null; currency: string };
export type GscQuery = { key: string; position: number; clicks: number; impressions: number };
export type GscData = { queries?: GscQuery[] } | null | undefined;
export type Advice = 'test' | 'organic' | 'skip';
export type KeywordPick = Keyword & { bid: number | null; value: number | null; organic: { position: number; clicks: number } | null; advice: Advice };
export type Campaign = { campaign: string; cost: number; impressions: number | null; clicks: number | null; conversions: number | null; value: number | null; currency: string };
export type CampaignRow = Campaign & { ctr: number | null; cpc: number | null; cpa: number | null; roas: number | null; flag: string };
export type CampaignSummary = { rows: CampaignRow[]; cost: number; clicks: number | null; conversions: number | null; value: number | null; cpa: number | null; roas: number | null; cpc: number | null; wasted: number; currency: string };

const num = (v: string | null | undefined): number | null => { if (v == null) return null; const t = String(v).replace(/[^\d.,\-]/g, '').replace(/,(?=\d{3}(\D|$))/g, '').replace(',', '.'); if (t === '' || t === '-' || t === '.') return null; const n = Number(t); return Number.isFinite(n) ? n : null; };

// Text of an uploaded file. Keyword Planner saves UTF-16 with a byte order mark.
export function decodeFile(buf: ArrayBuffer | ArrayBufferView): string {
  const b = buf instanceof ArrayBuffer ? new Uint8Array(buf) : new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(b.subarray(2));
  if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder('utf-16be').decode(b.subarray(2));
  return new TextDecoder('utf-8').decode(b);
}

const findHead = (rows: string[][], need: RegExp[]) => rows.findIndex((r) => need.every((re) => r.some((c) => re.test(c))));
const col = (head: string[], re: RegExp) => head.findIndex((c) => re.test(c));

// Keyword Planner "Keyword ideas" or "Search volume and forecasts" export.
export function readKeywordPlanner(text: string): { keywords: Keyword[]; error?: undefined } | { error: string; keywords?: undefined } {
  const rows = parseCsv(text);
  const hi = findHead(rows, [/^keyword$/i, /avg\.? monthly searches|monthly searches/i]);
  if (hi < 0) return { error: 'This isn\u2019t a Keyword Planner file. In Keyword Planner, open your keyword ideas and choose Download keyword ideas, CSV.' };
  const h = rows[hi];
  const at = { kw: col(h, /^keyword$/i), vol: col(h, /avg\.? monthly searches|monthly searches/i), comp: col(h, /^competition$/i), idx: col(h, /competition \(indexed value\)/i), low: col(h, /top of page bid \(low/i), high: col(h, /top of page bid \(high/i), cur: col(h, /^currency$/i) };
  const cur = (h[at.low] || h[at.high] || '').match(/\(([A-Z]{3})\)/)?.[1] || '';
  const list = rows.slice(hi + 1).filter((r) => r[at.kw]).map((r) => ({
    keyword: r[at.kw], volume: num(r[at.vol]), competition: at.comp >= 0 ? r[at.comp] || '' : '', index: at.idx >= 0 ? num(r[at.idx]) : null,
    bidLow: at.low >= 0 ? num(r[at.low]) : null, bidHigh: at.high >= 0 ? num(r[at.high]) : null, currency: at.cur >= 0 ? r[at.cur] : cur,
  }));
  if (!list.length) return { error: 'No keywords found in this file.' };
  return { keywords: list };
}

// Rank ideas: searches per unit of cost, lower competition first among equals.
export function keywordPicks(list: Keyword[], { gsc = null }: { gsc?: GscData } = {}): KeywordPick[] {
  const pos = new Map((gsc?.queries || []).map((q) => [q.key.toLowerCase(), q]));
  return list.map((k) => {
    const bid = k.bidHigh ?? k.bidLow;
    const g = pos.get(k.keyword.toLowerCase()) || null;
    const value = k.volume && bid ? k.volume / bid : null;
    let advice: Advice = 'test';
    if (g && g.position <= 3) advice = 'organic';
    else if (!k.volume) advice = 'skip';
    else if (/high/i.test(k.competition) && bid && k.volume < 100) advice = 'skip';
    return { ...k, bid, value, organic: g ? { position: g.position, clicks: g.clicks } : null, advice };
  }).sort((a, b) => Number(a.advice === 'skip') - Number(b.advice === 'skip') || (b.value ?? -1) - (a.value ?? -1) || (b.volume ?? 0) - (a.volume ?? 0));
}

// Searches you show up for on Google but rank low: candidates for ads while the page climbs.
export function paidGaps(gsc: GscData, limit = 15): GscQuery[] {
  return (gsc?.queries || []).filter((q) => q.position > 10 && q.impressions >= 20).sort((a, b) => b.impressions - a.impressions).slice(0, limit);
}

const C = {
  campaign: /^(campaign|campaign name|ad set name|ad name)$/i,
  cost: /^(cost|spend|amount spent( \(\w{3}\))?|amount spent)$/i,
  impressions: /^(impr\.?|impressions)$/i,
  clicks: /^(clicks|link clicks|interactions)$/i,
  conversions: /^(conversions|conv\.|results|purchases|leads|all conv\.)$/i,
  value: /^(conv\. value|conversion value|all conv\. value|purchase conversion value|purchases conversion value|website purchases conversion value)$/i,
  currency: /^(currency|currency code)$/i,
};
type CKey = keyof typeof C;

// Google Ads campaign report or Meta Ads Manager export: one row per campaign.
export function readCampaigns(text: string): { campaigns: Campaign[]; error?: undefined } | { error: string; campaigns?: undefined } {
  const rows = parseCsv(text);
  const hi = findHead(rows, [C.campaign, C.cost]);
  if (hi < 0) return { error: 'This file has no campaign and cost columns. Download a campaign report from Google Ads or Meta Ads Manager as CSV.' };
  const h = rows[hi];
  const at = Object.fromEntries((Object.entries(C) as Array<[CKey, RegExp]>).map(([k, re]) => [k, col(h, re)])) as Record<CKey, number>;
  const cur = (h[at.cost] || '').match(/\(([A-Z]{3})\)/)?.[1] || '';
  const list = rows.slice(hi + 1).filter((r) => r[at.campaign] && !/^total/i.test(r[at.campaign]) && !/^--$/.test(r[at.campaign])).map((r) => {
    const g = (k: CKey) => (at[k] >= 0 ? num(r[at[k]]) : null);
    return { campaign: r[at.campaign], cost: g('cost') || 0, impressions: g('impressions'), clicks: g('clicks'), conversions: g('conversions'), value: g('value'), currency: at.currency >= 0 ? r[at.currency] : cur };
  });
  if (!list.length) return { error: 'No campaigns found in this file.' };
  return { campaigns: list };
}

type CNum = 'cost' | 'impressions' | 'clicks' | 'conversions' | 'value';
export function campaignSummary(list: Campaign[]): CampaignSummary {
  const sum = (k: CNum) => list.reduce((s, c) => s + (c[k] || 0), 0), has = (k: CNum) => list.some((c) => c[k] != null);
  const rows = list.map((c) => ({
    ...c, ctr: c.impressions ? (c.clicks || 0) / c.impressions : null, cpc: c.clicks ? c.cost / c.clicks : null,
    cpa: c.conversions ? c.cost / c.conversions : null, roas: c.value != null && c.cost ? c.value / c.cost : null,
    flag: c.cost > 0 && has('conversions') && !c.conversions ? 'Spending with no conversions' : c.impressions && c.clicks != null && c.clicks / c.impressions < 0.005 ? 'Very few clicks for the views' : '',
  })).sort((a, b) => b.cost - a.cost);
  const cost = sum('cost'), conv = has('conversions') ? sum('conversions') : null, value = has('value') ? sum('value') : null, clicks = has('clicks') ? sum('clicks') : null;
  return { rows, cost, clicks, conversions: conv, value, cpa: conv ? cost / conv : null, roas: value != null && cost ? value / cost : null, cpc: clicks ? cost / clicks : null, wasted: rows.filter((r) => r.flag === 'Spending with no conversions').reduce((s, r) => s + r.cost, 0), currency: list.find((c) => c.currency)?.currency || '' };
}

// Public ad library pages for a competitor. The person opens them; nothing is fetched by Zoomly.
export function adLibraryLinks(host: string, name = ''): { google: string; meta: string; linkedin: string } {
  const h = String(host).toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/.*$/, '');
  const q = name || h.split('.')[0];
  return {
    google: `https://adstransparency.google.com/?region=anywhere&domain=${encodeURIComponent(h)}`,
    meta: `https://www.facebook.com/ads/library/?active_status=active&ad_type=all&country=ALL&q=${encodeURIComponent(q)}&search_type=keyword_unordered`,
    linkedin: `https://www.linkedin.com/ad-library/search?accountOwner=${encodeURIComponent(q)}`,
  };
}

// Ad text limits from Google Ads and Meta help pages.
export const AD_LIMITS = {
  google: { headline: 30, description: 90, path: 15, headlines: [3, 15], descriptions: [2, 4] },
  meta: { primary: 125, headline: 40, description: 30 },
} as const;

export type AdCheck = { id: string; ok: boolean; label: string; detail: string };

export function checkGoogleAd({ headlines = [], descriptions = [], keyword = '' }: { headlines?: string[]; descriptions?: string[]; keyword?: string }): AdCheck[] {
  const L = AD_LIMITS.google, hs = headlines.map((s) => s.trim()).filter(Boolean), ds = descriptions.map((s) => s.trim()).filter(Boolean);
  const kw = keyword.trim().toLowerCase();
  const long = (list: string[], max: number) => list.filter((s) => [...s].length > max);
  const lower = hs.map((s) => s.toLowerCase());
  return [
    { id: 'count_h', ok: hs.length >= L.headlines[0] && hs.length <= L.headlines[1], label: `${L.headlines[0]} to ${L.headlines[1]} headlines`, detail: `${hs.length} written` },
    { id: 'len_h', ok: !long(hs, L.headline).length, label: `Headlines at most ${L.headline} characters`, detail: long(hs, L.headline).length ? `Too long: ${long(hs, L.headline).join(' | ')}` : 'All fit' },
    { id: 'count_d', ok: ds.length >= L.descriptions[0] && ds.length <= L.descriptions[1], label: `${L.descriptions[0]} to ${L.descriptions[1]} descriptions`, detail: `${ds.length} written` },
    { id: 'len_d', ok: !long(ds, L.description).length, label: `Descriptions at most ${L.description} characters`, detail: long(ds, L.description).length ? `${long(ds, L.description).length} too long` : 'All fit' },
    { id: 'unique', ok: new Set(lower).size === lower.length, label: 'No repeated headlines', detail: new Set(lower).size === lower.length ? 'All different' : 'Some repeat' },
    { id: 'keyword', ok: !kw || lower.some((s) => s.includes(kw)), label: 'Keyword in at least one headline', detail: kw ? (lower.some((s) => s.includes(kw)) ? 'Found' : 'Not found') : 'Add a keyword to check' },
    { id: 'caps', ok: !hs.some((s) => /\b[A-Z]{5,}\b/.test(s)), label: 'No words in all capitals', detail: 'Google rejects ads that shout' },
    { id: 'excl', ok: !hs.some((s) => s.includes('!')), label: 'No exclamation marks in headlines', detail: 'Google doesn\u2019t allow them in headlines' },
  ];
}

export type UtmParts = { source?: string; medium?: string; campaign?: string; content?: string; term?: string };
// UTM-tagged link. Returns '' if the address isn't a web address.
export function utmLink(url: string, { source, medium, campaign, content = '', term = '' }: UtmParts): string {
  let u: URL; try { u = new URL(/^https?:\/\//i.test(url) ? url : 'https://' + url); } catch { return ''; }
  if (!/^https?:$/.test(u.protocol) || !u.hostname.includes('.')) return '';
  const set = (k: string, v: unknown) => { const s = String(v || '').trim().toLowerCase().replace(/\s+/g, '_'); if (s) u.searchParams.set(k, s); };
  set('utm_source', source); set('utm_medium', medium); set('utm_campaign', campaign); set('utm_content', content); set('utm_term', term);
  return u.toString();
}
