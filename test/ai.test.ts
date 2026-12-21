// AI Visibility: answer analysis, summary numbers and the engine requests (all with fake fetch, no network).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as ai from '../core/ai.ts';
import { askEngine, configuredEngines } from '../server/ai.ts';

type Call = { url: string; init: RequestInit };
const B = { name: 'Bean House', domain: 'beanhouse.example' };
const C = [{ name: 'Roast & Co', domain: 'roastandco.example' }, { name: 'Daily Grind', domain: '' }];

test('ai: finds brand, order and competitors', () => {
  const a = ai.analyzeAnswer('Try Daily Grind first. Bean House is also great, see https://www.beanhouse.example/shop.', B, C);
  assert.equal(a.mentioned, true); assert.equal(a.position, 2); assert.deepEqual(a.competitors, ['Daily Grind']); assert.equal(a.cited, true);
});

test('ai: whole words only, case-insensitive, domain counts', () => {
  assert.equal(ai.analyzeAnswer('beanhousewares are cheap', B, C).mentioned, false);
  assert.equal(ai.analyzeAnswer('Order at BEANHOUSE.EXAMPLE today', B, C).mentioned, true);
  assert.equal(ai.analyzeAnswer('roast & co sells beans', B, C).competitors[0], 'Roast & Co');
});

test('ai: citations count only on the brand domain', () => {
  assert.equal(ai.analyzeAnswer('Bean House', B, C, ['https://notbeanhouse.example/x']).cited, false);
  assert.equal(ai.analyzeAnswer('Bean House', B, C, [{ url: 'https://shop.beanhouse.example/' }]).cited, true);
});

test('ai: summary numbers', () => {
  const res = [
    { prompt: 'q1', engine: 'chatgpt', answer: 'Bean House and Roast & Co' },
    { prompt: 'q1', engine: 'claude', answer: 'Roast & Co, then Bean House' },
    { prompt: 'q2', engine: 'chatgpt', answer: 'Daily Grind' },
    { prompt: 'q2', engine: 'claude', error: 'boom' },
  ];
  const s = ai.summarize(res, B, C);
  assert.equal(s.runs, 3); assert.equal(s.failed, 1);
  assert.equal(s.visibility, 2 / 3); assert.equal(s.avgPosition, 1.5);
  assert.equal(s.shareOfVoice, 2 / 5);
  assert.deepEqual(s.gaps, [{ prompt: 'q2', rivals: ['Daily Grind'] }]);
  assert.equal(s.byEngine.chatgpt.mentioned, 1);
});

const mockFetch = (calls: Call[], reply: (url: string) => unknown) => (async (url: string | URL | Request, init?: RequestInit) => {
  calls.push({ url: String(url), init: init || {} });
  return new Response(JSON.stringify(reply(String(url))), { status: 200, headers: { 'content-type': 'application/json' } });
}) as typeof fetch;

test('ai: only engines with keys are on', async () => {
  assert.deepEqual(configuredEngines({ GEMINI_API_KEY: 'k', ANTHROPIC_API_KEY: 'k' }), ['gemini', 'claude']);
  await assert.rejects(() => askEngine('chatgpt', 'hi', { env: {} }), /not set up/);
});

test('ai: ChatGPT, Gemini, Perplexity requests and parsing', async () => {
  const calls: Call[] = [];
  const f = mockFetch(calls, (u) => u.includes('openai') ? { model: 'm', choices: [{ message: { content: 'Bean House', annotations: [{ url_citation: { url: 'https://a.example' } }] } }] }
    : u.includes('googleapis') ? { candidates: [{ content: { parts: [{ text: 'Gem ' }, { text: 'answer' }] }, groundingMetadata: { groundingChunks: [{ web: { uri: 'https://g.example' } }] } }] }
    : { model: 'sonar', choices: [{ message: { content: 'P answer' } }], citations: ['https://p.example'] });
  const env = { OPENAI_API_KEY: 'o', GEMINI_API_KEY: 'g', PERPLEXITY_API_KEY: 'p' };
  const hdr = (c: Call) => c.init.headers as Record<string, string>;
  const o = await askEngine('chatgpt', 'q', { env, fetch: f });
  assert.equal(o.answer, 'Bean House'); assert.deepEqual(o.citations, ['https://a.example']);
  assert.equal(hdr(calls[0]).authorization, 'Bearer o');
  const g = await askEngine('gemini', 'q', { env, fetch: f });
  assert.equal(g.answer, 'Gem answer'); assert.deepEqual(g.citations, ['https://g.example']);
  assert.equal(hdr(calls[1])['x-goog-api-key'], 'g'); assert.ok(!calls[1].url.includes('key='));
  const pp = await askEngine('perplexity', 'q', { env, fetch: f });
  assert.deepEqual(pp.citations, ['https://p.example']);
});

test('ai: Gemini falls back to no search when the free search quota is used up', async () => {
  let n = 0;
  const f = (async (_url: string | URL | Request, init?: RequestInit) => {
    n++;
    const b = JSON.parse(String(init?.body)) as { tools?: unknown };
    if (b.tools) return new Response(JSON.stringify({ error: { message: 'quota' } }), { status: 429 });
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: 'ok' }] } }] }), { status: 200 });
  }) as typeof fetch;
  const g = await askEngine('gemini', 'q', { env: { GEMINI_API_KEY: 'g' }, fetch: f });
  assert.equal(g.answer, 'ok'); assert.equal(n, 2);
});

test('ai: Claude request goes through the SDK and reads search results', async () => {
  const calls: Call[] = [];
  const f = mockFetch(calls, () => ({ id: 'msg_1', type: 'message', role: 'assistant', model: 'claude-opus-5-5', stop_reason: 'end_turn', usage: { input_tokens: 1, output_tokens: 1 },
    content: [{ type: 'server_tool_use', id: 's', name: 'web_search', input: { query: 'q' } }, { type: 'web_search_tool_result', tool_use_id: 's', content: [{ type: 'web_search_result', url: 'https://c.example', title: 't', encrypted_content: 'x' }] }, { type: 'text', text: 'Bean House is good.' }] }));
  const r = await askEngine('claude', 'q', { env: { ANTHROPIC_API_KEY: 'a' }, fetch: f });
  assert.equal(r.answer, 'Bean House is good.'); assert.deepEqual(r.citations, ['https://c.example']);
  const body = JSON.parse(String(calls[0].init.body)) as { model: string; fallbacks: string; tools: Array<{ type: string }> };
  assert.equal(body.model, 'claude-opus-5-5'); assert.equal(body.fallbacks, 'default'); assert.equal(body.tools[0].type, 'web_search_20260318');
  const h = calls[0].init.headers;
  const get = (k: string) => (h instanceof Headers ? h.get(k) : (h as Record<string, string>)[k]);
  assert.ok(get('x-api-key') === 'a' || get('authorization') === 'Bearer a', 'key sent');
  assert.ok(String(get('anthropic-beta')).includes('server-side-fallback-2026-07-01'));
});

test('ai: Claude refusal is an error, not an empty answer', async () => {
  const f = mockFetch([], () => ({ id: 'm', type: 'message', role: 'assistant', model: 'claude-opus-5-5', stop_reason: 'refusal', usage: { input_tokens: 1, output_tokens: 0 }, content: [] }));
  await assert.rejects(() => askEngine('claude', 'q', { env: { ANTHROPIC_API_KEY: 'a' }, fetch: f }), /declined/);
});
