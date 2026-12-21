// Social toolkit: pure helpers (browser and server). Works from the free post exports that
// Meta Business Suite (Facebook, Instagram), LinkedIn page analytics and X analytics give you.

export type Post = {
  date: string; platform: string; text: string; link: string; type: string;
  impressions: number | null; reach: number | null; likes: number | null; comments: number | null;
  shares: number | null; saves: number | null; clicks: number | null; engagements: number | null;
};
export type PlanItem = { id: string; date: string; platform: string; text: string; status: string };

// CSV with quoted cells, commas and line breaks inside quotes.
export function parseCsv(text = ''): string[][] {
  const s = String(text).replace(/^\uFEFF/, '');
  const top = s.split('\n').slice(0, 10).join('\n'); // title lines can come before the header
  const sep = (top.match(/\t/g) || []).length > (top.match(/,/g) || []).length ? '\t' : ',';
  const rows: string[][] = []; let row: string[] = [], cur = '', q = false;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (q) { if (ch === '"') { if (s[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; continue; }
    if (ch === '"') q = true;
    else if (ch === sep) { row.push(cur); cur = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && s[i + 1] === '\n') i++; row.push(cur); rows.push(row); row = []; cur = ''; }
    else cur += ch;
  }
  if (cur || row.length) { row.push(cur); rows.push(row); }
  return rows.map((r) => r.map((c) => c.trim())).filter((r) => r.some((c) => c));
}

const bad = (d: Date) => isNaN(d.getTime());

// "2026-12-01 14:05", "2026-12-01T14:05:00Z", "12/01/2026 14:05", "01/12/2026", "Dec 1, 2026 2:05 pm"
export function parseDate(v: unknown = ''): Date | null {
  const t = String(v ?? '').trim();
  if (!t) return null;
  let m = t.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{1,2}):(\d{2}))?/);
  if (m) { const d = /[zZ]|[+-]\d{2}:?\d{2}$/.test(t) && t.includes('T') ? new Date(t) : new Date(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0)); return bad(d) ? null : d; }
  m = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})(?:,?\s+(\d{1,2}):(\d{2})\s*([ap]m)?)?/i);
  if (m) {
    const a = +m[1], b = +m[2]; let y = +m[3]; if (y < 100) y += 2000;
    const [mo, d] = a > 12 ? [b, a] : [a, b]; // month first unless the first number can't be a month
    let h = +(m[4] || 0); if (m[6]) h = (h % 12) + (/p/i.test(m[6]) ? 12 : 0);
    const out = new Date(y, mo - 1, d, h, +(m[5] || 0)); return bad(out) ? null : out;
  }
  const d = new Date(t); return bad(d) ? null : d;
}

const COLS = {
  date: /^(publish(ed)? time|publish date|created date|created|date|time|posted|post date|date posted)$/i,
  text: /^(description|post|post text|text|message|title|caption|tweet text|post title|content)$/i,
  link: /^(permalink|post link|link|url|tweet permalink|post url)$/i,
  type: /^(post type|type|content type|media type)$/i,
  impressions: /^(impressions|views|post impressions|video views|plays)$/i,
  reach: /^(reach|post reach|accounts reached|unique impressions)$/i,
  likes: /^(likes|reactions|reactions, comments and shares|post reactions|likes and reactions)$/i,
  comments: /^(comments|replies|post comments)$/i,
  shares: /^(shares|reposts|retweets|post shares)$/i,
  saves: /^(saves|bookmarks)$/i,
  clicks: /^(clicks|link clicks|url clicks|total clicks|post clicks)$/i,
  engagements: /^(engagements|total engagements|engagement)$/i,
  network: /^(network|platform|channel|account type)$/i,
};
type ColKey = keyof typeof COLS;
const NUM = ['impressions', 'reach', 'likes', 'comments', 'shares', 'saves', 'clicks', 'engagements'] as const;
type NumKey = (typeof NUM)[number];
const num = (v: string | null | undefined): number | null => { if (v == null || v === '') return null; const n = Number(String(v).replace(/[,\s%]/g, '')); return Number.isFinite(n) ? n : null; };

export function guessPlatform(head: string[], name = ''): string {
  const h = head.join(' ').toLowerCase(), f = String(name).toLowerCase();
  if (/tweet|retweet|x-analytics|twitter/.test(h + ' ' + f)) return 'X';
  if (/linkedin/.test(f) || /\bcreated date\b.*\bpost title\b|\bclicks\b.*\bctr\b.*\bengagement rate\b/.test(h)) return 'LinkedIn';
  if (/instagram|\bsaves\b|accounts reached/.test(h + ' ' + f)) return 'Instagram';
  if (/facebook|\breactions\b|\bpage name\b/.test(h + ' ' + f)) return 'Facebook';
  return 'Other';
}

export type ReadPostsResult = { posts: Post[]; error: string; platform?: undefined; columns?: undefined } | { posts: Post[]; platform: string; columns: string[]; error?: undefined };

// One export file -> posts. Finds the header row (some exports put a title line above it).
export function readPosts(text: string, fileName = '', platform = ''): ReadPostsResult {
  const rows = parseCsv(text);
  const hi = rows.findIndex((r) => r.some((c) => COLS.date.test(c)) && r.some((c) => NUM.some((k) => COLS[k].test(c))));
  if (hi < 0) return { posts: [], error: 'This file has no date column and no numbers Zoomly can read. Use the post export from Meta Business Suite, LinkedIn or X.' };
  const head = rows[hi];
  const at: Partial<Record<ColKey, number>> = {};
  for (const [k, re] of Object.entries(COLS) as Array<[ColKey, RegExp]>) { const i = head.findIndex((c) => re.test(c)); if (i >= 0) at[k] = i; }
  const net = platform || guessPlatform(head, fileName);
  const cell = (r: string[], k: ColKey): string | undefined => (at[k] != null ? r[at[k]] : undefined);
  const posts: Post[] = [];
  for (const r of rows.slice(hi + 1)) {
    const date = parseDate(cell(r, 'date'));
    if (!date) continue; // total rows and notes
    const p = { date: date.toISOString(), platform: at.network != null && r[at.network] ? r[at.network] : net, text: at.text != null ? r[at.text] || '' : '', link: at.link != null ? r[at.link] || '' : '', type: at.type != null ? r[at.type] || '' : '' } as Post;
    for (const k of NUM) p[k] = at[k] != null ? num(r[at[k]]) : null;
    if (p.engagements == null) { const parts = (['likes', 'comments', 'shares', 'saves', 'clicks'] as NumKey[]).map((k) => p[k]).filter((v): v is number => v != null); p.engagements = parts.length ? parts.reduce((a, b) => a + b, 0) : null; }
    posts.push(p);
  }
  if (!posts.length) return { posts: [], error: 'No posts with a date were found in this file.' };
  return { posts, platform: net, columns: Object.keys(at) };
}

// Merge new posts into saved ones, dropping exact repeats (same platform, time and start of text).
export function mergePosts(old: Post[] = [], add: Post[] = []): Post[] {
  const key = (p: Post) => `${p.platform}|${p.date}|${p.text.slice(0, 40)}`;
  const m = new Map(old.map((p) => [key(p), p])); for (const p of add) m.set(key(p), p);
  return [...m.values()].sort((a, b) => b.date.localeCompare(a.date));
}

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const rateOf = (p: Post): number | null => { const base = p.impressions || p.reach; return base && p.engagements != null ? p.engagements / base : null; };

export type TimeGroup = { key: number; label: string; posts: number; rate: number };
export type PlatformRow = { name: string; posts: number; impressions: number | null; engagements: number | null; rate: number | null };
export type SocialSummary = {
  posts: number; from: string | null; to: string | null; impressions: number | null; engagements: number | null;
  rate: number | null; perWeek: number; platforms: PlatformRow[]; byDay: TimeGroup[]; byHour: TimeGroup[];
  bestDay: TimeGroup | null; bestHour: TimeGroup | null; top: Post[];
};

export function socialSummary(posts: Post[] = [], { days = 0, now = Date.now() }: { days?: number; now?: number } = {}): SocialSummary {
  const list = days ? posts.filter((p) => now - Date.parse(p.date) <= days * 864e5) : posts;
  const sum = (k: NumKey, l = list) => l.reduce((s, p) => s + (p[k] || 0), 0);
  const has = (k: NumKey, l = list) => l.some((p) => p[k] != null);
  const rate = (l: Post[]) => { const base = l.reduce((s, p) => s + (p.impressions || p.reach || 0), 0); return base && has('engagements', l) ? sum('engagements', l) / base : null; };
  const platforms = [...new Set(list.map((p) => p.platform))].map((name) => {
    const l = list.filter((p) => p.platform === name);
    return { name, posts: l.length, impressions: has('impressions', l) ? sum('impressions', l) : has('reach', l) ? sum('reach', l) : null, engagements: has('engagements', l) ? sum('engagements', l) : null, rate: rate(l) };
  }).sort((a, b) => b.posts - a.posts);
  // Best day and hour: average engagement rate per post, only where at least 2 posts went out.
  const group = (fn: (d: Date) => number, label: (k: number) => string): TimeGroup[] => {
    const m = new Map<number, number[]>(); for (const p of list) { const r = rateOf(p); if (r == null) continue; const k = fn(new Date(p.date)); const g = m.get(k) || []; g.push(r); m.set(k, g); }
    return [...m.entries()].map(([k, rs]) => ({ key: k, label: label(k), posts: rs.length, rate: rs.reduce((a, b) => a + b, 0) / rs.length })).sort((a, b) => a.key - b.key);
  };
  const byDay = group((d) => d.getDay(), (k) => DAYS[k]);
  const byHour = group((d) => Math.floor(d.getHours() / 3) * 3, (k) => `${String(k).padStart(2, '0')}:00 to ${String(k + 3).padStart(2, '0')}:00`);
  const best = (g: TimeGroup[]) => g.filter((x) => x.posts >= 2).sort((a, b) => b.rate - a.rate)[0] || null;
  const top = [...list].filter((p) => p.engagements != null).sort((a, b) => (rateOf(b) ?? -1) - (rateOf(a) ?? -1) || (b.engagements as number) - (a.engagements as number)).slice(0, 10);
  const first = list.length ? Math.min(...list.map((p) => Date.parse(p.date))) : 0, last = list.length ? Math.max(...list.map((p) => Date.parse(p.date))) : 0;
  const weeks = Math.max(1, (last - first) / (7 * 864e5));
  return {
    posts: list.length, from: first ? new Date(first).toISOString() : null, to: last ? new Date(last).toISOString() : null,
    impressions: has('impressions') ? sum('impressions') : has('reach') ? sum('reach') : null, engagements: has('engagements') ? sum('engagements') : null,
    rate: rate(list), perWeek: list.length / weeks, platforms, byDay, byHour, bestDay: best(byDay), bestHour: best(byHour), top,
  };
}

export type NetLimits = { max: number; fold: number; tags: number; note: string };
// What each network shows and allows, from their own help pages.
export const LIMITS: Record<'X' | 'LinkedIn' | 'Instagram' | 'Facebook', NetLimits> = {
  X: { max: 280, fold: 280, tags: 2, note: 'Links count as 23 characters.' },
  LinkedIn: { max: 3000, fold: 210, tags: 5, note: 'About 210 characters show before "see more".' },
  Instagram: { max: 2200, fold: 125, tags: 30, note: 'Links in captions can\u2019t be clicked; about 125 characters show before "more".' },
  Facebook: { max: 63206, fold: 125, tags: 3, note: 'About 125 characters show before "See more" on phones.' },
};

export type Check = { id: string; ok: boolean; label: string; detail: string };
export type CaptionResult = { len: number; max: number; tags: number; links: number; checks: Check[]; note: string; score: number };

export function checkCaption(text = '', platform = 'LinkedIn'): CaptionResult {
  const L = (LIMITS as Record<string, NetLimits>)[platform] || LIMITS.LinkedIn;
  const t = String(text);
  const links = t.match(/https?:\/\/\S+/g) || [];
  const len = platform === 'X' ? [...t.replace(/https?:\/\/\S+/g, '')].length + links.length * 23 : [...t].length;
  const tags = t.match(/(^|\s)#[\p{L}\p{N}_]+/gu) || [];
  const first = t.split(/\n/)[0].trim();
  const checks: Check[] = [
    { id: 'length', ok: len > 0 && len <= L.max, label: `Within ${L.max.toLocaleString('en')} characters`, detail: `${len.toLocaleString('en')} characters` },
    { id: 'hook', ok: first.length > 0 && [...first].length <= L.fold, label: `First line fits before the cut-off (${L.fold})`, detail: `${[...first].length} characters in the first line` },
    { id: 'tags', ok: tags.length <= L.tags, label: `At most ${L.tags} hashtags`, detail: `${tags.length} hashtag${tags.length === 1 ? '' : 's'}` },
    { id: 'links', ok: !(platform === 'Instagram' && links.length), label: platform === 'Instagram' ? 'No links in the caption' : 'Links are fine here', detail: `${links.length} link${links.length === 1 ? '' : 's'}` },
    { id: 'ask', ok: /\?|comment|tell us|share|reply|let us know|link in bio|sign up|book|shop|read more|learn more/i.test(t), label: 'Asks readers to do something', detail: 'A question or a clear next step' },
  ];
  return { len, max: L.max, tags: tags.length, links: links.length, checks, note: L.note, score: Math.round((checks.filter((c) => c.ok).length / checks.length) * 100) };
}

// Posting plan, kept in the browser: [{id, date, platform, text, status}]
export function planCsv(plan: Array<Pick<PlanItem, 'date' | 'platform' | 'status' | 'text'>> = []): string {
  const q = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  return ['date,platform,status,text', ...[...plan].sort((a, b) => a.date.localeCompare(b.date)).map((p) => [p.date, p.platform, p.status, p.text].map(q).join(','))].join('\n');
}
