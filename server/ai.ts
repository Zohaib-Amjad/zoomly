// Ask one AI engine one question and return its answer and the sources it cites.
// Each engine is switched on by its API key in the environment; nothing is called without one.
import Anthropic from '@anthropic-ai/sdk';
import { ENGINES, isEngine, type EngineId } from '../core/ai.ts';

const SYSTEM = 'Answer the way you would answer a member of the public. Name specific companies, products or websites where that helps, and keep the answer under 250 words.';
const TIMEOUT = 90_000;

export type Env = Record<string, string | undefined>;
type FetchFn = typeof globalThis.fetch;
export type EngineAnswer = { answer: string; citations: string[]; model?: string };
type Opts = { system: string; search: boolean };

export function configuredEngines(env: Env = process.env): string[] {
  return (Object.keys(ENGINES) as EngineId[]).filter((k) => !!env[ENGINES[k].env]);
}

// Loose shapes of the providers' JSON answers.
type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

async function postJson(f: FetchFn, url: string, headers: Record<string, string>, body: unknown): Promise<Json> {
  const res = await f(url, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body), signal: AbortSignal.timeout(TIMEOUT) });
  const text = await res.text();
  let data: Json | null; try { data = JSON.parse(text) as Json; } catch { data = null; }
  if (!res.ok) throw new Error(`${res.status} ${data?.error?.message || data?.message || text.slice(0, 200)}`);
  return data as Json;
}

const strings = (list: unknown[]): string[] => list.filter((x): x is string => typeof x === 'string' && !!x);

const providers: Record<EngineId, (prompt: string, env: Env, f: FetchFn, o: Opts) => Promise<EngineAnswer>> = {
  async chatgpt(prompt, env, f, o) {
    const d = await postJson(f, 'https://api.openai.com/v1/chat/completions', { authorization: `Bearer ${env.OPENAI_API_KEY}` }, {
      model: env.OPENAI_MODEL || 'gpt-4o-mini',
      messages: [{ role: 'system', content: o.system }, { role: 'user', content: prompt }],
    });
    const msg: Json = d.choices?.[0]?.message || {};
    const cites = strings(((msg.annotations || []) as Json[]).map((a) => a.url_citation?.url));
    return { answer: msg.content || '', citations: cites, model: d.model };
  },

  async gemini(prompt, env, f, o) {
    const model = env.GEMINI_MODEL || 'gemini-2.5-flash';
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
    const key = { 'x-goog-api-key': env.GEMINI_API_KEY || '' };
    const body = { systemInstruction: { parts: [{ text: o.system }] }, contents: [{ role: 'user', parts: [{ text: prompt }] }] };
    let d: Json;
    // Google Search grounding has a smaller free quota; when it is used up, answer without it.
    if (!o.search) d = await postJson(f, url, key, body);
    else {
      try { d = await postJson(f, url, key, { ...body, tools: [{ google_search: {} }] }); }
      catch (e) { if (!/^(429|400)/.test((e as Error).message)) throw e; d = await postJson(f, url, key, body); }
    }
    const c: Json = d.candidates?.[0] || {};
    const answer = ((c.content?.parts || []) as Json[]).map((p) => p.text || '').join('');
    const cites = strings(((c.groundingMetadata?.groundingChunks || []) as Json[]).map((g) => g.web?.uri));
    return { answer, citations: cites, model };
  },

  async perplexity(prompt, env, f, o) {
    const d = await postJson(f, 'https://api.perplexity.ai/chat/completions', { authorization: `Bearer ${env.PERPLEXITY_API_KEY}` }, {
      model: env.PERPLEXITY_MODEL || 'sonar',
      messages: [{ role: 'system', content: o.system }, { role: 'user', content: prompt }],
    });
    const cites: unknown[] = d.citations || ((d.search_results || []) as Json[]).map((s) => s.url);
    return { answer: d.choices?.[0]?.message?.content || '', citations: strings(cites), model: d.model };
  },

  async claude(prompt, env, f, o) {
    const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, fetch: f, timeout: TIMEOUT });
    const search = o.search && env.CLAUDE_WEB_SEARCH !== '0';
    const msg = await client.beta.messages.create({
      model: env.CLAUDE_MODEL || 'claude-opus-5-5',
      max_tokens: 4000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'low' },
      system: o.system,
      messages: [{ role: 'user', content: prompt }],
      ...(search ? { tools: [{ type: 'web_search_20260318' as const, name: 'web_search' as const, max_uses: 3 }] } : {}),
    });
    if (msg.stop_reason === 'refusal') throw new Error('Claude declined to answer this question');
    let answer = '';
    const cites: string[] = [];
    for (const b of msg.content) {
      if (b.type === 'text') {
        answer += b.text;
        for (const c of (b.citations || []) as Array<{ url?: string | null }>) if (c.url) cites.push(c.url);
      } else if (b.type === 'web_search_tool_result' && Array.isArray(b.content)) {
        for (const r of b.content as Array<{ url?: string }>) if (r.url) cites.push(r.url);
      }
    }
    return { answer, citations: [...new Set(cites)], model: msg.model };
  },
};

export type AskOptions = { env?: Env; fetch?: FetchFn; system?: string; search?: boolean; maxLength?: number };

// system / search / maxLength let other toolkits (Content) reuse the same providers.
export async function askEngine(engine: string, prompt: unknown, { env = process.env, fetch: f = globalThis.fetch, system = SYSTEM, search = true, maxLength = 1000 }: AskOptions = {}): Promise<EngineAnswer> {
  if (!isEngine(engine)) throw new Error('Unknown engine');
  if (!env[ENGINES[engine].env]) throw new Error(`${ENGINES[engine].name} is not set up on this server`);
  const p = String(prompt || '').trim();
  if (!p) throw new Error('Empty question');
  if (p.length > maxLength) throw new Error(`Question is too long (${maxLength.toLocaleString('en-US')} characters at most)`);
  return providers[engine](p, env, f, { system, search });
}
