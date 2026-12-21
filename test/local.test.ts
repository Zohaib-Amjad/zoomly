import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import * as lc from '../core/local.ts';
import { startFixture } from './fixture-site.ts';

test('local: name, phone and address check', () => {
  const html = `<html><body><h1>Corner Bakery</h1><p>Call <a href="tel:+92-21-3456-7890">021 3456 7890</a></p><p>14 Garden Road, Lahore</p>
    <script type="application/ld+json">{"@type":"Bakery","name":"Corner Bakery","telephone":"+92 21 3456 7890","address":{"streetAddress":"14 Garden Rd","addressLocality":"Lahore"},"openingHours":"Mo-Sa 08:00-20:00"}</script></body></html>`;
  const pages = [{ url: 'https://x.test/', text: lc.pageText(html), telLinks: ['+92-21-3456-7890'], schemas: lc.localSchemas(html) }];
  const r = lc.napCheck(pages, { name: 'Corner Bakery', phone: '+92 21 3456 7890', address: '14 Garden Road, Lahore' });
  const ok = Object.fromEntries(r.checks.map((c) => [c.id, c.ok]));
  assert.ok(ok.name && ok.phone && ok.address && ok.schema && ok.hours, JSON.stringify(ok));
  assert.equal(ok.schema_match, false, 'Garden Rd vs Garden Road is a mismatch');
  assert.equal(r.mismatch[0].field, 'address');
  assert.ok(r.score > 70 && r.score < 100);
  const none = lc.napCheck([{ url: 'https://x.test/', text: 'Hello', telLinks: [], schemas: [] }], { name: 'Corner Bakery', phone: '0213456', address: '14 Garden Road' });
  assert.equal(none.score, 0);
});

test('local: structured data from what the owner typed', () => {
  const d = JSON.parse(lc.schemaFor({ name: 'Corner Bakery', phone: '+92 21 3456 7890', address: '14 Garden Road, Lahore, Pakistan', website: 'cornerbakery.pk', hours: 'Mo-Sa 08:00-20:00\nnot hours', type: 'Bakery' }));
  assert.equal(d['@type'], 'Bakery'); assert.equal(d.name, 'Corner Bakery'); assert.equal(d.telephone, '+92 21 3456 7890');
  assert.equal(d.address.streetAddress, '14 Garden Road'); assert.equal(d.address.addressLocality, 'Lahore');
  assert.deepEqual(d.openingHours, ['Mo-Sa 08:00-20:00']);
  assert.ok(String(d.url).startsWith('https://cornerbakery.pk'));
});

test('local: pasted reviews', () => {
  const list = lc.parseReviews('5 stars\nGreat bread, friendly staff\n\n2/5\nLate delivery and cold bread\nOwner reply: Sorry about that\n\n★★★★\nFresh bread and friendly service');
  assert.equal(list.length, 3);
  assert.deepEqual(list.map((r) => r.rating), [5, 2, 4]);
  assert.deepEqual(list.map((r) => r.replied), [false, true, false]);
  const s = lc.reviewSummary(list);
  assert.equal(s.count, 3); assert.equal(s.unanswered, 2); assert.ok(Math.abs(s.avg! - 11 / 3) < 0.01);
  assert.ok(s.praise.some((w) => w.word === 'friendly'), JSON.stringify(s.praise));
  assert.ok(lc.replyDraft(list[1], 'Corner Bakery').length > 20);
});

test('local: Business Profile performance file', () => {
  const p = lc.perfSummary('Date,Calls,Website clicks,Directions\n2026-12-01,3,10,4\n2026-12-02,1,7,2\n')!;
  assert.deepEqual(p.metrics.map((m) => [m.name, m.total]), [['Calls', 4], ['Website clicks', 17], ['Directions', 6]]);
  assert.equal(p.days.length, 2);
  assert.equal(lc.perfSummary('just words'), null);
});

// server/local.ts needs server/crawl.ts and core/market.ts, written by other parts of the port; wait for them.
async function loadLocal(): Promise<typeof import('../server/local.ts')> {
  const need = ['../server/crawl.ts', '../core/market.ts'].map((p) => new URL(p, import.meta.url));
  for (let i = 0; i < 5 && !need.every((f) => existsSync(f)); i++) await new Promise((r) => setTimeout(r, 60_000));
  process.env.ZOOMLY_ALLOW_PRIVATE = '1';
  return import('../server/local.ts');
}

test('local: website scan reads home and contact pages', { timeout: 400_000 }, async (t) => {
  const { server, port } = await startFixture();
  t.after(() => server.close());
  const { scanLocal } = await loadLocal();
  const s = await scanLocal(`http://127.0.0.1:${port}`);
  const paths = s.pages.map((p) => new URL(p.url).pathname);
  assert.ok(paths.includes('/') && paths.includes('/contact') && paths.includes('/about'), paths.join(' '));
  assert.ok(s.pages[0].schemas.length >= 1);
  await assert.rejects(() => scanLocal('not a site'), /Add your website/);
});
