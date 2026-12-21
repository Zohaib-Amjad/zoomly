// POST { engine, prompt } -> { answer, citations, model }
// Each call costs money with the AI provider, so calls are capped per visitor.
import { askEngine } from '../../../server/ai.ts';
import { json, rateLimit, readJson } from '../../../server/http.ts';

export const runtime = 'nodejs';
export const maxDuration = 120;
export const dynamic = 'force-dynamic';

export async function POST(req: Request): Promise<Response> {
  const limited = rateLimit(req, 'ai-check', 120, 'ZOOMLY_AI_HOURLY_LIMIT');
  if (limited) return limited;
  let body: { engine?: unknown; prompt?: unknown };
  try { body = await readJson(req); } catch { return json(400, { error: 'Bad request' }); }
  try { return json(200, await askEngine(String(body.engine || ''), body.prompt)); }
  catch (e) {
    const message = (e as Error).message || 'Failed';
    return json(/not set up|Unknown|Empty|too long/.test(message) ? 400 : 502, { error: message });
  }
}

export function GET(): Response {
  return json(405, { error: 'Use POST' });
}
