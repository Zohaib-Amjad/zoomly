// PR toolkit: pure helpers (browser and server). Mentions come from free news sources: the GDELT
// project's news index and Google News search feeds, fetched by the server, or found by Claude with
// web search in the preview page.

export type Mention = {
  title: string; url: string; date: string | null; source: string; domain: string; via: string;
  language?: string; country?: string; snippet?: string;
};
export type NameMentions = { name: string; mentions: Mention[]; errors: string[] };
export type PrRun = { at: string; days: number; names: NameMentions[]; fresh?: string[] };
export type PrTarget = { outlet: string; domain: string; about: string[]; example: Mention };
export type PrSummary = {
  days: number; share: Array<{ name: string; count: number; share: number }>; count: number;
  outlets: Array<{ name: string; n: number }>; targets: PrTarget[]; byDay: Array<{ day: string; n: number }>; latest: Mention[];
};

const squash = (x: unknown = '') => String(x).toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
export const hostOf = (u = ''): string => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };

// RSS from Google News search: <item><title>…</title><link>…</link><pubDate>…</pubDate><source url="…">Name</source></item>
export function parseRss(xml = ''): Mention[] {
  const un = (s = '') => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&').trim();
  return [...String(xml).matchAll(/<item>([\s\S]*?)<\/item>/g)].map((m) => {
    const tag = (t: string) => un(m[1].match(new RegExp(`<${t}[^>]*>([\\s\\S]*?)<\\/${t}>`))?.[1] || '');
    const src = m[1].match(/<source[^>]*url="([^"]*)"[^>]*>([\s\S]*?)<\/source>/);
    const title = tag('title'), source = src ? un(src[2]) : '';
    return { title: source && title.endsWith(' - ' + source) ? title.slice(0, -(source.length + 3)) : title, url: tag('link'), date: tag('pubDate') ? new Date(tag('pubDate')).toISOString() : null, source, domain: src ? hostOf(un(src[1])) : '', via: 'Google News' };
  }).filter((x) => x.title && /^https?:\/\//.test(x.url));
}

type GdeltArticle = { url?: string; title?: string; seendate?: string; domain?: string; language?: string; sourcecountry?: string };

// GDELT DOC 2.0 article list (JSON).
export function parseGdelt(data: { articles?: GdeltArticle[] } | null | undefined): Mention[] {
  const d = (s = '') => { const m = String(s).match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/); return m ? `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}Z` : null; };
  return (data?.articles || []).filter((a): a is GdeltArticle & { url: string; title: string } => !!(a.url && a.title)).map((a) => ({ title: a.title.trim(), url: a.url, date: d(a.seendate), source: a.domain || hostOf(a.url), domain: a.domain || hostOf(a.url), language: a.language || '', country: a.sourcecountry || '', via: 'GDELT' }));
}

// Keep articles that really name the brand, drop repeats (same title or same address).
export function cleanMentions(list: Mention[], name: string, exclude: string[] = []): Mention[] {
  const n = squash(name), ex = exclude.map(squash).filter(Boolean);
  const seen = new Set<string>(), out: Mention[] = [];
  for (const a of list.sort((x, y) => String(y.date).localeCompare(String(x.date)))) {
    const t = squash(a.title) + ' ' + squash(a.snippet || '');
    if (n && !(` ${t} `).includes(` ${n} `) && !t.replace(/ /g, '').includes(n.replace(/ /g, ''))) continue;
    if (ex.some((e) => t.includes(e))) continue;
    const k1 = squash(a.title).slice(0, 80), k2 = a.url.replace(/[?#].*$/, '');
    if (seen.has(k1) || seen.has(k2)) continue;
    seen.add(k1); seen.add(k2); out.push(a);
  }
  return out;
}

// names: [{name, mentions[]}], first is you.
export function prSummary(names: Array<{ name: string; mentions: Mention[] }>, { days = 30, now = Date.now() }: { days?: number; now?: number } = {}): PrSummary {
  const inRange = (a: Mention) => !a.date || now - Date.parse(a.date) <= days * 864e5;
  const rows = names.map((x) => ({ name: x.name, mentions: x.mentions.filter(inRange) }));
  const total = rows.reduce((s, r) => s + r.mentions.length, 0);
  const me = rows[0] || { name: '', mentions: [] };
  const outlets = new Map<string, number>(); for (const a of me.mentions) { const k = a.source || a.domain; if (k) outlets.set(k, (outlets.get(k) || 0) + 1); }
  // Outlets that wrote about a competitor but not about you: people to pitch.
  const mine = new Set(me.mentions.map((a) => a.domain || a.source));
  const targets = new Map<string, { outlet: string; domain: string; about: Set<string>; example: Mention }>();
  for (const r of rows.slice(1)) for (const a of r.mentions) { const k = a.domain || a.source; if (!k || mine.has(k)) continue; const t = targets.get(k) || { outlet: a.source || k, domain: a.domain, about: new Set<string>(), example: a }; t.about.add(r.name); targets.set(k, t); }
  const byDay = new Map<string, number>(); for (const a of me.mentions) if (a.date) { const d = a.date.slice(0, 10); byDay.set(d, (byDay.get(d) || 0) + 1); }
  return {
    days, share: rows.map((r) => ({ name: r.name, count: r.mentions.length, share: total ? r.mentions.length / total : 0 })),
    count: me.mentions.length, outlets: [...outlets.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([name, n]) => ({ name, n })),
    targets: [...targets.values()].map((t) => ({ ...t, about: [...t.about] })).sort((a, b) => b.about.length - a.about.length).slice(0, 15),
    byDay: [...byDay.entries()].sort().map(([day, n]) => ({ day, n })), latest: me.mentions.slice(0, 30),
  };
}

// Which mentions are new since the last check (by address).
export function newSince<T extends { url: string }>(prev: T[] = [], cur: T[] = []): T[] {
  const old = new Set(prev.map((a) => a.url));
  return cur.filter((a) => !old.has(a.url));
}

export const PREVIEW_PROMPT = (name: string, days: number): string => `Search the web for news articles and blog posts from the last ${days} days that mention "${name}". Reply with JSON only, no other text: an array of up to 15 objects {"title":"…","url":"https://…","source":"publication name","date":"YYYY-MM-DD"}. Include only articles you found in your search results that really mention "${name}". If you find none, reply [].`;

export function parsePreviewList(text = ''): Mention[] {
  const m = String(text).match(/\[[\s\S]*\]/);
  if (!m) return [];
  let arr: unknown; try { arr = JSON.parse(m[0]); } catch { return []; }
  type Raw = { title: string; url: string; source?: unknown; date?: unknown };
  return (Array.isArray(arr) ? arr : []).filter((a): a is Raw => !!a && typeof a.title === 'string' && /^https:\/\//.test(a.url || '')).slice(0, 15)
    .map((a) => ({ title: a.title.slice(0, 300), url: a.url, source: String(a.source || hostOf(a.url)).slice(0, 100), domain: hostOf(a.url), date: typeof a.date === 'string' && /^\d{4}-\d{2}-\d{2}/.test(a.date) ? new Date(a.date.slice(0, 10)).toISOString() : null, via: 'Claude web search' }));
}
