// Local toolkit: pure helpers (browser and server).

export type LocalSchema = { type: string; name: string; telephone: string; address: string; hours: boolean; geo: boolean; sameAs: number };
export type ScanPage = { url: string; text: string; telLinks: string[]; schemas: LocalSchema[] };
/** Result of a website scan (localStorage key `localScan`, and the /api/local-scan response). */
export type LocalScan = { at: string; site: string; pages: ScanPage[] };
/** The owner's details as on their Google listing (localStorage key `localBiz`). */
export type LocalBiz = { name: string; phone: string; address: string; website: string; hours: string; type: string };
export type NapRow = { url: string; name: boolean; phone: boolean; address: boolean; schema: boolean };
export type NapCheck = { id: string; ok: boolean; label: string; fix: string };
export type NapMismatch = { field: 'name' | 'phone' | 'address'; listing: string; site: string };
export type NapResult = { rows: NapRow[]; checks: NapCheck[]; score: number; mismatch: NapMismatch[]; schema: LocalSchema | null };
export type Review = { rating: number | null; text: string; replied: boolean };
export type ReviewSummary = {
  count: number; rated: number; avg: number | null; dist: Array<{ stars: number; n: number }>; unanswered: number;
  praise: Array<{ word: string; n: number }>; complaints: Array<{ word: string; n: number }>;
};
/** Business Profile performance summary (localStorage key `localPerf`). */
export type PerfSummary = { metrics: Array<{ name: string; total: number }>; days: Array<{ date: string; values: Array<number | null> }>; rows: number };

const squash = (x: unknown = ''): string => String(x).toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^\p{L}\p{N}]+/gu, '');
const digits = (x: unknown = ''): string => String(x).replace(/\D+/g, '');

type Json = Record<string, unknown>;
const arr = (v: unknown): unknown[] => ([] as unknown[]).concat(v ?? []);
const str = (v: unknown): string => (v === undefined || v === null ? '' : String(v));

// Find JSON-LD blocks with a business type and read name, phone and address from them.
export function localSchemas(html = ''): LocalSchema[] {
  const out: LocalSchema[] = [];
  for (const m of html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    let data: unknown; try { data = JSON.parse(m[1].trim()); } catch { continue; }
    const graph = data && typeof data === 'object' ? (data as Json)['@graph'] : undefined;
    const items = arr(graph || data).flat();
    for (const raw of items) {
      const it = (raw && typeof raw === 'object' ? raw : {}) as Json;
      const type = arr(it['@type']).join(' ');
      if (!/LocalBusiness|Organization|Store|Restaurant|Cafe|CafeOrCoffeeShop|Shop|Service|Clinic|Dentist|Hotel|Bakery|Salon/i.test(type)) continue;
      const a = (it.address || {}) as Json | string;
      let address: string;
      if (typeof a === 'string') address = a;
      else {
        const country = a.addressCountry && typeof a.addressCountry === 'object' ? (a.addressCountry as Json).name || a.addressCountry : a.addressCountry;
        address = [a.streetAddress, a.addressLocality, a.addressRegion, a.postalCode, country].filter(Boolean).join(', ');
      }
      out.push({ type, name: str(it.name), telephone: str(it.telephone), address, hours: !!(it.openingHours || it.openingHoursSpecification), geo: !!it.geo, sameAs: arr(it.sameAs).length });
    }
  }
  return out;
}

export const pageText = (html = ''): string => html.replace(/<(script|style|noscript)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

// Does each page show the business name, phone and street address the way the listing has them?
// pages: [{url, text, telLinks[], schemas[]}]; biz: {name, phone, address}
export function napCheck(pages: Array<Partial<ScanPage> & { url: string; text: string }>, biz: Partial<LocalBiz>): NapResult {
  const phone = digits(biz.phone).slice(-9), street = squash(String(biz.address || '').split(',')[0]), name = squash(biz.name);
  const rows: NapRow[] = pages.map((p) => {
    const t = squash(p.text), d = digits(p.text) + ' ' + (p.telLinks || []).map(digits).join(' ');
    return { url: p.url, name: !!name && t.includes(name), phone: phone.length >= 7 && d.includes(phone), address: street.length >= 4 && t.includes(street), schema: (p.schemas || []).length > 0 };
  });
  const schemas = pages.flatMap((p) => p.schemas || []);
  const sc = schemas[0] || null;
  const mismatch: NapMismatch[] = [];
  if (sc) {
    if (name && sc.name && squash(sc.name) !== name) mismatch.push({ field: 'name', listing: str(biz.name), site: sc.name });
    if (phone && sc.telephone && !digits(sc.telephone).endsWith(phone)) mismatch.push({ field: 'phone', listing: str(biz.phone), site: sc.telephone });
    if (street && sc.address && !squash(sc.address).includes(street)) mismatch.push({ field: 'address', listing: str(biz.address), site: sc.address });
  }
  const any = (k: 'name' | 'phone' | 'address') => rows.some((r) => r[k]);
  const checks: NapCheck[] = [
    { id: 'name', ok: any('name'), label: 'Business name shown on the site', fix: 'Show the business name exactly as on your Google listing.' },
    { id: 'phone', ok: any('phone'), label: 'Phone number matches the listing', fix: 'Show the same phone number as your Google listing, ideally as a tap-to-call link.' },
    { id: 'address', ok: any('address'), label: 'Street address matches the listing', fix: 'Show the full street address as written on your Google listing, on the contact page and in the footer.' },
    { id: 'schema', ok: !!sc, label: 'Business details in structured data', fix: 'Add LocalBusiness structured data (Zoomly writes it for you below).' },
    { id: 'schema_match', ok: !!sc?.name && !mismatch.length, label: 'Structured data matches the listing', fix: sc && !sc.name ? 'The structured data has no business name, phone or address yet. Use the code Zoomly writes below.' : sc ? 'Make the structured data use the same name, phone and address as the listing.' : 'Add structured data first.' },
    { id: 'hours', ok: !!sc?.hours, label: 'Opening hours in structured data', fix: 'Add opening hours to the structured data so Google can show them.' },
  ];
  const score = Math.round((checks.filter((c) => c.ok).length / checks.length) * 100);
  return { rows, checks, score, mismatch, schema: sc };
}

const DAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
// LocalBusiness JSON-LD from what the person typed. hours: "Mo-Sa 09:00-21:00" style lines.
export function schemaFor(biz: Partial<LocalBiz>): string {
  const parts = String(biz.address || '').split(',').map((s) => s.trim()).filter(Boolean);
  const hours = String(biz.hours || '').split('\n').map((l) => l.trim()).filter((l) => /^(Mo|Tu|We|Th|Fr|Sa|Su)/.test(l));
  const d = {
    '@context': 'https://schema.org',
    '@type': biz.type || 'LocalBusiness',
    name: biz.name || undefined,
    url: biz.website ? (/^https?:/.test(biz.website) ? biz.website : 'https://' + biz.website) : undefined,
    telephone: biz.phone || undefined,
    address: parts.length ? { '@type': 'PostalAddress', streetAddress: parts[0], addressLocality: parts[1], addressRegion: parts.length > 3 ? parts[2] : undefined, addressCountry: parts.length > 2 ? parts.at(-1) : undefined } : undefined,
    openingHours: hours.length ? hours : undefined,
  };
  return JSON.stringify(d, null, 2);
}
export const HOURS_HELP = `Format: ${DAYS.slice(0, 6).join(', ')}, Su then times, e.g. Mo-Fr 09:00-18:00`;

// Lines that start the owner's answer under a review, as Google, Facebook and review exports write them.
const REPLY = /\n\s*(?:response from the owner|owner(?:'s)? (?:response|reply)|reply from|response from|replied)/i;

// Pasted reviews: one review per block (blank line between), rating as "5 stars", "5/5", "★★★★☆" or a leading 1-5.
export function parseReviews(text = ''): Review[] {
  return String(text).split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean).slice(0, 300).map((b) => {
    let rating: number | null = null;
    const stars = b.match(/★+/);
    const m = b.match(/\b([1-5])(?:\.0)?\s*(?:\/\s*5|stars?|star rating)\b/i) || b.match(/^([1-5])\b(?![.,]\d)/);
    if (m) rating = +m[1]; else if (stars) rating = Math.min(5, stars[0].length);
    const replied = REPLY.test(b);
    const body = b.split(REPLY)[0].replace(/★+☆*/g, '').replace(/\b[1-5](?:\.0)?\s*(?:\/\s*5|stars?)\b/i, '').trim();
    return { rating, text: body, replied };
  });
}

const STOP = new Set('the a an and or but to of in on at for with is was were it this that i we they you my our your me us very so too not no just had have has be been are as from by they there their its it\'s really also all get got would will could can one place time here more'.split(' '));
const terms = (t: string): string[] => (t.toLowerCase().match(/\p{L}{3,}/gu) || []).filter((w) => !STOP.has(w));

export function reviewSummary(reviews: Review[]): ReviewSummary {
  const rated = reviews.filter((r): r is Review & { rating: number } => !!r.rating);
  const dist = [5, 4, 3, 2, 1].map((s) => ({ stars: s, n: rated.filter((r) => r.rating === s).length }));
  const avg = rated.length ? rated.reduce((s, r) => s + r.rating, 0) / rated.length : null;
  const freq = (list: Review[]) => { const m = new Map<string, number>(); for (const r of list) for (const w of new Set(terms(r.text))) m.set(w, (m.get(w) || 0) + 1); return m; };
  const good = freq(rated.filter((r) => r.rating >= 4)), bad = freq(rated.filter((r) => r.rating <= 3));
  const top = (m: Map<string, number>, other: Map<string, number>) => [...m.entries()].filter(([w, n]) => n >= 2 && n > (other.get(w) || 0)).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([w, n]) => ({ word: w, n }));
  return { count: reviews.length, rated: rated.length, avg, dist, unanswered: reviews.filter((r) => !r.replied).length, praise: top(good, bad), complaints: top(bad, good) };
}

// A plain, kind reply to start from. The person edits and posts it themselves.
export function replyDraft(review: Review, bizName = 'us'): string {
  const r = review.rating || 0, name = bizName || 'us';
  if (r >= 4) return `Thank you so much for the kind words! We're really glad you enjoyed your visit, and we hope to see you again soon at ${name}.`;
  if (r === 3) return `Thank you for the honest feedback. We're glad parts of your visit went well, and we'd like to do better on the rest. If you're happy to tell us more, please get in touch so we can make it right next time.`;
  return `We're sorry your visit didn't go as it should have, and thank you for telling us. We'd like to understand what happened and put it right. Please get in touch with us directly so we can help.`;
}

// Business Profile performance export (any CSV of numbers): totals per column, and daily rows if there is a date column.
export function perfSummary(csvText = ''): PerfSummary | null {
  const lines = String(csvText).replace(/^\uFEFF/, '').split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) return null;
  const split = (l: string) => { const out: string[] = []; let cur = '', q = false; for (const ch of l) { if (ch === '"') q = !q; else if (ch === ',' && !q) { out.push(cur); cur = ''; } else cur += ch; } out.push(cur); return out.map((s) => s.trim()); };
  // Some exports put a description line above the header: use the first line with 2 or more cells.
  const hi = Math.max(0, lines.findIndex((l) => split(l).length >= 2));
  const head = split(lines[hi]);
  const rows = lines.slice(hi + 1).map(split).filter((r) => r.length === head.length);
  const num = (v: string): number | null => { const n = Number(String(v).replace(/[,\s]/g, '')); return Number.isFinite(n) && String(v).trim() !== '' ? n : null; };
  const dateCol = head.findIndex((h, i) => /date|day|month/i.test(h) || rows.every((r) => /^\d{4}-\d{2}(-\d{2})?$|^\d{1,2}\/\d{1,2}\/\d{2,4}$/.test(r[i])));
  const metrics = head.map((h, i) => ({ name: h, i })).filter((c) => c.i !== dateCol && rows.length && rows.every((r) => num(r[c.i]) !== null))
    .map((c) => ({ name: c.name, total: rows.reduce((s, r) => s + (num(r[c.i]) as number), 0) }));
  if (!metrics.length) return null;
  return { metrics, days: dateCol >= 0 ? rows.map((r) => ({ date: r[dateCol], values: metrics.map((m) => num(r[head.indexOf(m.name)])) })) : [], rows: rows.length };
}
