// The crawler refuses private addresses unless ZOOMLY_ALLOW_PRIVATE=1 (SSRF guard).
// Separate file so the module loads without the env var that seo.test.ts sets.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { startFixture } from './fixture-site.ts';

delete process.env.ZOOMLY_ALLOW_PRIVATE;
// A query string gives a fresh module instance, as v0.1's test did (path kept in a variable for the type checker).
const fresh: string = '../server/crawl.ts?fresh=1';
const mod = (await import(fresh)) as typeof import('../server/crawl.ts');

let fx: Awaited<ReturnType<typeof startFixture>>;
before(async () => { fx = await startFixture(); });
after(() => fx?.server.close());

test('blocks private addresses when not allowed', async () => {
  await assert.rejects(() => mod.auditSite('http://127.0.0.1:' + fx.port), /Private/);
  await assert.rejects(() => mod.auditSite('http://localhost:' + fx.port), /Private/);
});
