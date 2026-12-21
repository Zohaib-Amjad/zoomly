// AI Visibility: read an AI answer and say whether a brand and its competitors show up.
// Runs in the browser and in Node (no DOM needed).

export type EngineId = 'chatgpt' | 'gemini' | 'perplexity' | 'claude';

export const ENGINES: Record<EngineId, { name: string; env: string }> = {
  chatgpt: { name: 'ChatGPT', env: 'OPENAI_API_KEY' },
  gemini: { name: 'Gemini', env: 'GEMINI_API_KEY' },
  perplexity: { name: 'Perplexity', env: 'PERPLEXITY_API_KEY' },
  claude: { name: 'Claude', env: 'ANTHROPIC_API_KEY' },
};

export const ENGINE_IDS = Object.keys(ENGINES) as EngineId[];
export const isEngine = (k: string): k is EngineId => Object.hasOwn(ENGINES, k);
/** Display name of an engine id, or the id itself when unknown. */
export const engineName = (k: string): string => (isEngine(k) ? ENGINES[k].name : k);

export type Entity = { name?: string; domain?: string };
export type Citation = string | { url?: string } | null | undefined;

export type Analysis = {
  mentioned: boolean;
  position: number | null;
  competitors: string[];
  cited: boolean;
  sources: string[];
};

/** One answer as Zoomly stores it in `aiRuns`. */
export type AiResult = {
  prompt: string;
  engine: string;
  answer?: string;
  citations?: Citation[];
  model?: string;
  source?: string;
  at?: string;
  error?: string;
  a?: Analysis;
};

const escRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function cleanDomain(d: unknown): string {
  return String(d || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/.*$/, '');
}

// Words that identify one entity: its name, and its domain both with and without the TLD.
function terms(e: Entity): string[] {
  const out: string[] = [];
  const name = String(e.name || '').trim();
  if (name) out.push(name);
  const d = cleanDomain(e.domain);
  if (d) { out.push(d); const stem = d.split('.')[0]; if (stem.length >= 4 && stem.toLowerCase() !== name.toLowerCase()) out.push(stem); }
  return out;
}

/** First position (character index) at which any of the entity's terms appears as a whole word, or -1. */
export function firstMention(text: string, e: Entity): number {
  let best = -1;
  for (const t of terms(e)) {
    const re = new RegExp(`(^|[^\\p{L}\\p{N}])${escRe(t)}(?=$|[^\\p{L}\\p{N}])`, 'iu');
    const m = re.exec(text);
    if (m) { const i = m.index + m[1].length; if (best < 0 || i < best) best = i; }
  }
  return best;
}

const urlsIn = (text: string): string[] => String(text).match(/https?:\/\/[^\s)\]>"']+/g) || [];
const hostOf = (u: string) => { try { return new URL(u).hostname.toLowerCase().replace(/^www\./, ''); } catch { return ''; } };
const onDomain = (u: string, d: string) => { const h = hostOf(u); return !!d && (h === d || h.endsWith('.' + d)); };

/** One answer -> what it says about the brand. */
export function analyzeAnswer(answer: unknown, brand: Entity, competitors: Entity[] = [], citations: Citation[] = []): Analysis {
  const text = String(answer || '');
  const all: Array<Entity & { me?: boolean }> = [{ ...brand, me: true }, ...competitors.filter((c) => c && (c.name || c.domain))];
  const hits = all
    .map((e) => ({ name: e.name || cleanDomain(e.domain), me: !!e.me, at: firstMention(text, e) }))
    .filter((h) => h.at >= 0)
    .sort((a, b) => a.at - b.at);
  const mine = hits.findIndex((h) => h.me);
  const cited = (citations || []).map((c) => (typeof c === 'string' ? c : c?.url)).filter((u): u is string => !!u);
  const links = [...new Set([...cited, ...urlsIn(text)])];
  const bd = cleanDomain(brand.domain);
  return {
    mentioned: mine >= 0,
    position: mine >= 0 ? mine + 1 : null,
    competitors: hits.filter((h) => !h.me).map((h) => h.name),
    cited: links.some((u) => onDomain(u, bd)),
    sources: links.slice(0, 20),
  };
}

export type EngineCell = { mentioned: boolean; position: number | null; cited: boolean; competitors: string[] };
export type PromptRow = { prompt: string; engines: Record<string, EngineCell>; mentioned: number; runs: number; rivals: string[] };
export type Voice = { name: string; me: boolean; mentions: number; share: number; rate: number };
export type Summary = {
  runs: number;
  failed: number;
  visibility: number;
  avgPosition: number | null;
  citedRate: number;
  shareOfVoice: number;
  voice: Voice[];
  byEngine: Record<string, { runs: number; mentioned: number; cited: number }>;
  prompts: PromptRow[];
  gaps: Array<{ prompt: string; rivals: string[] }>;
};

/** Many results -> the numbers on the dashboard. */
export function summarize(results: AiResult[], brand: Entity, competitors: Entity[] = []): Summary {
  const ok = results.filter((r) => !r.error);
  const rows = ok.map((r) => ({ ...r, a: r.a || analyzeAnswer(r.answer, brand, competitors, r.citations) }));
  const n = rows.length;
  const mentioned = rows.filter((r) => r.a.mentioned);
  const positions = mentioned.map((r) => r.a.position as number);
  const count = new Map<string, number>([[brand.name || cleanDomain(brand.domain), mentioned.length]]);
  for (const c of competitors) count.set(c.name || cleanDomain(c.domain), 0);
  for (const r of rows) for (const c of r.a.competitors) count.set(c, (count.get(c) || 0) + 1);
  const total = [...count.values()].reduce((s, v) => s + v, 0);
  const me = brand.name || cleanDomain(brand.domain);
  const voice = [...count.entries()]
    .map(([name, m]) => ({ name, me: name === me, mentions: m, share: total ? m / total : 0, rate: n ? m / n : 0 }))
    .sort((a, b) => b.mentions - a.mentions || (b.me ? 1 : 0) - (a.me ? 1 : 0));
  const byEngine: Summary['byEngine'] = {};
  for (const r of rows) { const e = (byEngine[r.engine] ||= { runs: 0, mentioned: 0, cited: 0 }); e.runs++; if (r.a.mentioned) e.mentioned++; if (r.a.cited) e.cited++; }
  const prompts = [...new Set(rows.map((r) => r.prompt))].map((p) => {
    const rs = rows.filter((r) => r.prompt === p);
    const eng: Record<string, EngineCell> = {};
    for (const r of rs) eng[r.engine] = { mentioned: r.a.mentioned, position: r.a.position, cited: r.a.cited, competitors: r.a.competitors };
    const rivals = [...new Set(rs.flatMap((r) => r.a.competitors))];
    return { prompt: p, engines: eng, mentioned: rs.filter((r) => r.a.mentioned).length, runs: rs.length, rivals };
  });
  return {
    runs: n,
    failed: results.length - n,
    visibility: n ? mentioned.length / n : 0,
    avgPosition: positions.length ? positions.reduce((s, v) => s + v, 0) / positions.length : null,
    citedRate: n ? rows.filter((r) => r.a.cited).length / n : 0,
    shareOfVoice: total ? (count.get(me) || 0) / total : 0,
    voice,
    byEngine,
    prompts,
    gaps: prompts.filter((p) => p.mentioned === 0 && p.rivals.length).map((p) => ({ prompt: p.prompt, rivals: p.rivals })),
  };
}
