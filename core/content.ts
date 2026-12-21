// Content toolkit: pure helpers used in the browser and on the server.

/** One Search Console search row, as the Search Console toolkit stores it. */
export type Query = { key: string; impressions: number; clicks: number; position: number; ctr?: number };
export type TopicAction = 'write' | 'improve' | 'keep';
export type Topic = { topic: string; queries: Query[]; impressions: number; clicks: number; position: number; action: TopicAction };
export type Heading = { level: number; text: string };
export type DraftCheck = { id: string; ok: boolean; label: string; fix: string; w: number };
export type DraftResult = {
  score: number; words: number; sentences: number; reading: number | null; uses: number; density: number;
  headings: Heading[]; checks: DraftCheck[]; related: Array<{ term: string; covered: boolean }>;
};
/** The saved draft form (localStorage key `contentDraft`). */
export type ContentDraft = { keyword: string; title: string; draft: string; related: string[] };

const STOP = new Set('a an and are as at be best by can do does for from get how i in is it my near of on or the to top vs what when where which who why with you your me buy online cheap free 2024 2025 2026 2027'.split(' '));
const words = (s: string): string[] => String(s).toLowerCase().normalize('NFKC').match(/[\p{L}\p{N}]+(?:['’][\p{L}]+)?/gu) || [];
const sig = (q: string, skip: Set<string>): string[] => words(q).filter((w) => w.length > 2 && !STOP.has(w) && !skip.has(w));
const squash = (x: string): string => x.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

// Group Search Console queries into topics. A query joins the topic word that carries the most
// impressions across all queries. Searches that contain your brand name are left out.
export function topicClusters(queries: Query[] = [], brandWords: string[] = []): Topic[] {
  const brandSq = brandWords.map(squash).filter((w) => w.length > 1);
  const skip = new Set(brandWords.flatMap(words));
  const weight = new Map<string, number>(), df = new Map<string, number>();
  for (const q of queries) for (const w of new Set(sig(q.key, skip))) { weight.set(w, (weight.get(w) || 0) + (q.impressions || 0) + 1); df.set(w, (df.get(w) || 0) + 1); }
  // a word in most searches (like "coffee" on a coffee site) says nothing about the topic, so prefer a more specific one
  const common = (w: string) => queries.length >= 6 && (df.get(w) || 0) / queries.length > 0.4;
  const groups = new Map<string, Query[]>();
  for (const q of queries) {
    if (brandSq.some((b) => squash(q.key).includes(b))) continue; // brand searches are people looking for you, not topics
    const all = sig(q.key, skip);
    if (!all.length) continue;
    const ws = all.filter((w) => !common(w)).length ? all.filter((w) => !common(w)) : all;
    const head = ws.reduce((a, b) => ((weight.get(b) || 0) > (weight.get(a) || 0) ? b : a));
    if (!groups.has(head)) groups.set(head, []);
    groups.get(head)!.push(q);
  }
  return [...groups.entries()].map(([topic, qs]) => {
    const impressions = qs.reduce((s, q) => s + (q.impressions || 0), 0);
    const clicks = qs.reduce((s, q) => s + (q.clicks || 0), 0);
    const position = impressions ? qs.reduce((s, q) => s + (q.position || 0) * (q.impressions || 0), 0) / impressions : 0;
    const action: TopicAction = position > 10 ? 'write' : position > 3 ? 'improve' : 'keep';
    return { topic, queries: [...qs].sort((a, b) => b.impressions - a.impressions), impressions, clicks, position, action };
  }).sort((a, b) => b.impressions - a.impressions);
}

const QUESTION = /^(how|what|why|when|where|which|who|whose|can|could|is|are|does|do|did|should|will|kya|kaise|kahan)\b|\?$/i;
export const questions = (queries: Query[] = []): Query[] => queries.filter((q) => QUESTION.test(q.key.trim())).sort((a, b) => b.impressions - a.impressions);

const strip = (h: string): string => h.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#0?39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/[ \t]+/g, ' ').trim();

// Draft text: plain text with optional markdown headings (#, ##), or pasted HTML.
export function readDraft(input = ''): { text: string; headings: Heading[] } {
  const raw = String(input);
  if (/<\/?(p|h[1-6]|div|article|li)\b/i.test(raw)) {
    const heads = [...raw.matchAll(/<h([1-6])[^>]*>([\s\S]*?)<\/h\1>/gi)].map((m) => ({ level: +m[1], text: strip(m[2]) }));
    const body = strip(raw.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<\/(p|h[1-6]|li|div)>/gi, '\n'));
    return { text: body, headings: heads };
  }
  const headings = [...raw.matchAll(/^(#{1,6})\s+(.+)$/gm)].map((m) => ({ level: m[1].length, text: m[2].trim() }));
  return { text: raw.replace(/^#{1,6}\s+/gm, ''), headings };
}

function syllables(w: string): number {
  const s = w.toLowerCase().replace(/[^a-z]/g, '');
  if (!s) return 0;
  if (s.length <= 3) return 1;
  const m = s.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, '').replace(/^y/, '').match(/[aeiouy]{1,2}/g);
  return Math.max(1, m ? m.length : 1);
}

const contains = (hay: string, needle: string): boolean => { const n = squash(needle); return !!n && squash(hay).includes(n); };

// Score a draft for one target search. related: other searches from the same topic.
export function checkDraft({ keyword = '', title = '', draft = '', related = [] }: Partial<ContentDraft>): DraftResult {
  const { text, headings } = readDraft(draft);
  const ws = words(text);
  const sentences = text.split(/[.!?]+(?:\s|$)|\n{2,}/).map((s) => s.trim()).filter((s) => words(s).length >= 3);
  const nWords = ws.length, nSent = Math.max(sentences.length, 1);
  const syl = ws.reduce((s, w) => s + syllables(w), 0);
  const reading = nWords ? Math.round(206.835 - 1.015 * (nWords / nSent) - 84.6 * (syl / Math.max(nWords, 1))) : null;
  const kw = keyword.trim();
  const kwWords = words(kw);
  let uses = 0;
  if (kwWords.length) for (let i = 0; i + kwWords.length <= ws.length; i++) if (kwWords.every((w, j) => ws[i + j] === w)) uses++;
  const first100 = ws.slice(0, 100).join(' ');
  const h1 = headings.find((h) => h.level === 1)?.text || '';
  const subs = headings.filter((h) => h.level >= 2);
  const longSent = sentences.filter((s) => words(s).length > 25).length;
  const rel = [...new Set(related.map((r) => r.trim()).filter((r) => r && r.toLowerCase() !== kw.toLowerCase()))].slice(0, 20);
  const relHit = rel.filter((r) => { const rw = sig(r, new Set(kwWords)); return rw.length ? rw.every((w) => ws.includes(w)) : contains(text, r); });
  const density = nWords ? (uses * Math.max(kwWords.length, 1)) / nWords : 0;
  const t = title || h1;
  const checks: DraftCheck[] = [
    { id: 'kw_title', ok: !!kw && contains(t, kw), label: 'Search phrase in the title', fix: `Put "${kw}" in the page title, near the start.`, w: 15 },
    { id: 'title_len', ok: t.length >= 30 && t.length <= 60, label: 'Title is 30 to 60 characters', fix: `The title is ${t.length} characters. Google shows about 60.`, w: 8 },
    { id: 'kw_intro', ok: !!kw && contains(first100, kw), label: 'Search phrase in the first 100 words', fix: 'Say what the page is about in the opening lines.', w: 12 },
    { id: 'length', ok: nWords >= 600, label: 'At least 600 words', fix: `The draft has ${nWords} words. Pages that rank for most searches go deeper than that.`, w: 15 },
    { id: 'subheads', ok: subs.length >= 3, label: 'At least 3 subheadings', fix: 'Break the page into sections with subheadings (## in plain text, or H2 in HTML).', w: 10 },
    { id: 'density', ok: uses >= 2 && density <= 0.04, label: 'Search phrase used naturally', fix: uses < 2 ? `"${kw}" appears ${uses} time${uses === 1 ? '' : 's'}. Use it a few times where it reads naturally.` : 'The phrase is repeated too often. Use other wording in places.', w: 10 },
    { id: 'readable', ok: reading !== null && reading >= 50, label: 'Easy to read', fix: 'Use shorter sentences and plainer words.', w: 10 },
    { id: 'long_sent', ok: longSent <= Math.max(1, Math.floor(nSent * 0.15)), label: 'Few very long sentences', fix: `${longSent} sentences run over 25 words. Split them.`, w: 5 },
    { id: 'related', ok: !rel.length || relHit.length / rel.length >= 0.5, label: 'Covers related searches', fix: 'Answer more of the related searches listed below.', w: 15 },
  ];
  const total = checks.reduce((s, c) => s + c.w, 0);
  const score = Math.round((checks.filter((c) => c.ok).reduce((s, c) => s + c.w, 0) / total) * 100);
  return { score, words: nWords, sentences: sentences.length, reading, uses, density, headings, checks, related: rel.map((r) => ({ term: r, covered: relHit.includes(r) })) };
}

export const readingLabel = (r: number | null): string => r === null ? '\u2013' : r >= 70 ? 'Easy' : r >= 50 ? 'Fairly easy' : r >= 30 ? 'Hard' : 'Very hard';

// Prompts for the free AI helpers (Gemini key on the server, Claude in the preview, or pasted into any free chat).
export const WRITER_SYSTEM = 'You are a senior SEO content editor. Be specific and practical. Write plain text with short headings and bullet lists. Do not invent statistics.';
const clip = (s: unknown, n: number): string => String(s || '').trim().slice(0, n);
export function briefPrompt(keyword: string, related: string[] = []): string {
  const rel = related.filter(Boolean).slice(0, 15).map((r) => '- ' + clip(r, 120)).join('\n');
  return `Write a content brief for a web page that should rank on Google for the search "${clip(keyword, 120)}".${rel ? `\n\nRelated searches people use:\n${rel}` : ''}\n\nGive:\n1. A page title under 60 characters\n2. A meta description under 155 characters\n3. An outline of H2 and H3 sections\n4. The questions the page must answer\n5. A target length in words\n6. What the pages ranking now cover, and one way to do better than them`;
}
export function improvePrompt(keyword: string, draft: string): string {
  return `Here is a draft web page meant to rank on Google for "${clip(keyword, 120)}". Suggest the 6 changes that would help it most, in order, each with an example rewrite where useful. Keep the writer's voice.\n\nDRAFT:\n${clip(draft, 12000)}`;
}
