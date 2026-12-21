import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import * as ct from '../core/content.ts';

// server/ai.ts is written by another part of the port; wait for it if it is not there yet.
async function loadAi(): Promise<typeof import('../server/ai.ts')> {
  const file = new URL('../server/ai.ts', import.meta.url);
  for (let i = 0; i < 5 && !existsSync(file); i++) await new Promise((r) => setTimeout(r, 60_000));
  return import('../server/ai.ts');
}

test('content: topics group searches, skip brand and generic words', () => {
  const q = ([['coffee beans karachi', 400, 2.7], ['best coffee beans', 100, 7], ['espresso beans', 80, 9.5], ['bean house coffee', 300, 1.2], ['cold brew recipe', 50, 12], ['how to brew v60', 70, 10.5], ['v60 guide', 60, 4.6], ['coffee shop', 10, 20]] as Array<[string, number, number]>)
    .map(([key, impressions, position]) => ({ key, impressions, clicks: 1, position }));
  const cl = ct.topicClusters(q, ['Bean House']);
  const byTopic = Object.fromEntries(cl.map((c) => [c.topic, c]));
  assert.ok(!cl.some((c) => c.queries.some((x) => x.key === 'bean house coffee')), 'brand search left out');
  assert.equal(byTopic.beans.queries.length, 3);
  assert.ok(!byTopic.coffee, 'coffee is in most searches, so not a topic');
  assert.equal(byTopic.v60.queries.length, 2);
  assert.equal(byTopic.beans.action, 'improve');
  assert.deepEqual(ct.questions(q).map((x) => x.key), ['how to brew v60']);
});

test('content: draft checks', () => {
  const body = Array.from({ length: 70 }, (_, i) => `Step ${i} of the pour over is simple and quick to learn at home.`).join(' ');
  const draft = `# Pour over guide\n\nThis pour over guide covers the basics. ${body}\n\n## Grind\n\nGrind medium fine for pour over coffee.\n\n## Water\n\nUse water at 94 degrees.\n\n## Ratio\n\nUse a v60 ratio of one to sixteen.`;
  const r = ct.checkDraft({ keyword: 'pour over guide', title: 'Pour over guide: brew better coffee at home', draft, related: ['v60 ratio', 'cold brew recipe'] });
  const ok = Object.fromEntries(r.checks.map((c) => [c.id, c.ok]));
  assert.ok(ok.kw_title && ok.kw_intro && ok.length && ok.subheads && ok.title_len, JSON.stringify(ok));
  assert.equal(r.uses, 2);
  assert.deepEqual(r.related.map((x) => x.covered), [true, false]);
  assert.ok(r.score > 70 && r.score <= 100);
  const thin = ct.checkDraft({ keyword: 'espresso', title: 'x', draft: 'Short text about tea. Nothing else here.' });
  assert.ok(!thin.checks.find((c) => c.id === 'kw_title')!.ok && thin.score < 40);
});

test('content: HTML drafts and prompts', () => {
  const h = ct.readDraft('<h1>Title</h1><p>Hello &amp; welcome</p><h2>Part</h2><script>x()</script>');
  assert.deepEqual(h.headings.map((x) => x.level), [1, 2]); assert.ok(h.text.includes('Hello & welcome') && !h.text.includes('x()'));
  assert.ok(ct.briefPrompt('v60 guide', ['how to brew v60']).includes('- how to brew v60'));
  assert.ok(ct.improvePrompt('v60', 'a'.repeat(20000)).length < 13000);
});

test('content: AI help uses free Gemini first, with its own instructions', { timeout: 400_000 }, async () => {
  const { askEngine } = await loadAi();
  let sent: { url: string; body: Record<string, any> } | undefined; // eslint-disable-line @typescript-eslint/no-explicit-any
  const fake = (async (url: string, init: { body: string }) => {
    sent = { url, body: JSON.parse(init.body) };
    return { ok: true, status: 200, text: async () => JSON.stringify({ candidates: [{ content: { parts: [{ text: 'brief' }] } }] }) };
  }) as unknown as typeof fetch;
  const d = await askEngine('gemini', ct.briefPrompt('v60', []), { env: { GEMINI_API_KEY: 'k' }, fetch: fake, system: ct.WRITER_SYSTEM, search: false, maxLength: 14000 });
  assert.equal(d.answer, 'brief');
  assert.equal(sent!.body.systemInstruction.parts[0].text, ct.WRITER_SYSTEM);
  assert.ok(!sent!.body.tools, 'no search when asked not to');
  await assert.rejects(() => askEngine('gemini', 'x'.repeat(1001), { env: { GEMINI_API_KEY: 'k' }, fetch: fake }), /too long/);
});
