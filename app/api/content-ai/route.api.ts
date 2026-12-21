import { askEngine, configuredEngines } from '../../../server/ai.ts';
import { json, rateLimit, readJson } from '../../../server/http.ts';
import { briefPrompt, improvePrompt, WRITER_SYSTEM } from '../../../core/content.ts';

// POST {task:'brief'|'improve', keyword, related[], draft} -> {text, sources, engine}
// Uses the first AI model with a key, free Gemini first. Prompts are built here, so this is not an open AI proxy.
export const runtime = 'nodejs';
export const maxDuration = 120;
export const dynamic = 'force-dynamic';

const ORDER = ['gemini', 'claude', 'chatgpt', 'perplexity'];

type Body = { task?: unknown; keyword?: unknown; related?: unknown; draft?: unknown };

export async function POST(req: Request): Promise<Response> {
  if (rateLimit(req, 'content-ai', 40, 'ZOOMLY_CONTENT_HOURLY_LIMIT')) return json(429, { error: 'Too many requests this hour. Try again later.' });
  let b: Body; try { b = await readJson<Body>(req); } catch { return json(400, { error: 'Bad request' }); }
  const engines = configuredEngines();
  const engine = ORDER.find((e) => engines.includes(e));
  if (!engine) return json(400, { error: 'No AI model is set up on this server. Copy the prompt into a free AI chat instead.' });
  const keyword = String(b.keyword || '').trim();
  if (!keyword) return json(400, { error: 'Add the search phrase first' });
  const brief = b.task !== 'improve';
  if (!brief && String(b.draft || '').trim().length < 50) return json(400, { error: 'Paste a draft first' });
  const prompt = brief ? briefPrompt(keyword, Array.isArray(b.related) ? b.related.map(String) : []) : improvePrompt(keyword, String(b.draft));
  try {
    const d = await askEngine(engine, prompt, { system: WRITER_SYSTEM, search: brief, maxLength: 14000 });
    return json(200, { text: d.answer, sources: d.citations, engine });
  } catch (e) {
    return json(502, { error: (e as Error).message || 'AI request failed' });
  }
}

export function GET(): Response {
  return json(405, { error: 'Use POST' });
}
