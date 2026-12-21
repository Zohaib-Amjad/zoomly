// Traffic & Market: tech detection, sitemaps, Search Console summary, Tranco ranks and site scans (local fixture only).
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import * as mk from '../core/market.ts';
import { startFixture } from './fixture-site.ts';

// The scanner refuses private addresses unless this is set before server/crawl.ts loads.
process.env.ZOOMLY_ALLOW_PRIVATE = '1';
type MarketModule = typeof import('../server/market.ts');
let market: MarketModule;
let server: Server;
let base = '';

// server/crawl.ts is written by another slice; wait for it if it is not there yet.
async function loadMarket(): Promise<MarketModule> {
  for (let i = 0; ; i++) {
    try { return await import('../server/market.ts'); }
    catch (e) {
      if (i >= 5 || !/crawl|Cannot find module|ERR_MODULE_NOT_FOUND/.test(String((e as Error).message))) throw e;
      await new Promise((r) => setTimeout(r, 60_000));
    }
  }
}

before(async () => {
  market = await loadMarket();
  const f = await startFixture();
  server = f.server; base = `http://127.0.0.1:${f.port}`;
});
after(() => { server?.close(); });

test('market: detects platform, analytics, ads and hosting', () => {
  const html = '<link href="/wp-content/themes/x.css"><script src="https://www.googletagmanager.com/gtag/js?id=G-ABC"></script><script src="https://connect.facebook.net/en_US/fbevents.js"></script>';
  const names = mk.detectTech(html, { 'cf-ray': '1', server: 'cloudflare' }).map((x) => x.name);
  for (const n of ['WordPress', 'Google Analytics', 'Meta Pixel', 'Cloudflare']) assert.ok(names.includes(n), n);
  assert.ok(!names.includes('Shopify'));
});

test('market: sitemap counting and cleaning hosts', () => {
  assert.deepEqual(mk.parseSitemap('<urlset><url><loc>a</loc></url><url><loc> b </loc></url></urlset>'), { kind: 'urlset', count: 2, children: [] });
  assert.equal(mk.parseSitemap('<sitemapindex><sitemap><loc>x.xml</loc></sitemap></sitemapindex>').kind, 'index');
  assert.equal(mk.cleanHost('https://WWW.Example.com/path?x'), 'example.com');
  assert.ok(mk.validHost('shop.example.co.uk')); assert.ok(!mk.validHost('localhost')); assert.ok(!mk.validHost('bad host.com'));
});

test('market: traffic summary from Search Console data', () => {
  const g = { dates: [{ key: '2026-01-01', clicks: 10, impressions: 100 }, { key: '2026-01-02', clicks: 10, impressions: 100 }, { key: '2026-01-03', clicks: 15, impressions: 100 }, { key: '2026-01-04', clicks: 15, impressions: 100 }],
    queries: [{ key: 'bean house coffee', clicks: 30 }, { key: 'best coffee beans', clicks: 10 }], countries: [{ key: 'pak', clicks: 3 }, { key: 'usa', clicks: 1 }], pages: [], devices: [] };
  const s = mk.trafficSummary(g, ['Bean House']);
  assert.equal(s.clicks, 50); assert.equal(s.change, 0.5); assert.equal(s.brandShare, 0.75);
  assert.equal(s.countries[0].share, 0.75); assert.equal(mk.countryName('pak'), 'Pakistan');
  assert.equal(mk.trafficSummary(g, []).brandShare, null);
});

test('market: share of traffic from typed visits', () => {
  const s = mk.shareOfTraffic([{ host: 'a', visits: 300 }, { host: 'b', visits: 100 }, { host: 'c', visits: NaN }]);
  assert.deepEqual(s.map((x) => [x.host, x.share]), [['a', 0.75], ['b', 0.25]]);
});

test('market: Tranco rank, newest and 4 weeks before', async () => {
  const urls: string[] = [];
  const fake = async (u: string) => { urls.push(u); return { ok: true, status: 200, json: async () => ({ ranks: [{ date: '2026-11-10', rank: 900 }, { date: '2026-12-16', rank: 700 }, { date: '2026-11-18', rank: 800 }] }) }; };
  const r = await market.trancoRank('example.com', { fetch: fake });
  assert.equal(urls[0], 'https://tranco-list.eu/api/ranks/domain/example.com');
  assert.equal(r.rank, 700); assert.equal(r.before?.rank, 800);
  assert.deepEqual(await market.trancoRank('x.com', { fetch: async () => ({ ok: true, status: 200, json: async () => ({ ranks: [] }) }) }), { rank: null });
  assert.ok((await market.trancoRank('x.com', { fetch: async () => ({ ok: false, status: 429, json: async () => ({}) }) })).error);
  assert.ok((await market.trancoRank('x.com', { fetch: async () => { throw new Error('net'); } })).error);
});

test('market: scans a site (title, sitemap pages)', async () => {
  const s = await market.scanSite(base);
  assert.ok(s.ok, s.ok ? '' : s.error);
  assert.ok(s.title.length > 0);
  assert.equal(s.sitemap.found, true); assert.equal(s.sitemap.pages, 3);
  assert.ok(Array.isArray(s.tech)); assert.equal(s.https, false);
});

test('market: snapshot rejects bad input, keeps order', async () => {
  await assert.rejects(() => market.marketSnapshot(['not a site']), /at least one website/);
  const d = await market.marketSnapshot(['127.0.0.1.invalid-test', 'Example.ORG', 'example.org'], { fetch: async () => ({ ok: true, status: 200, json: async () => ({ ranks: [{ date: '2026-12-16', rank: 5 }] }) }), gapMs: 0 });
  assert.deepEqual(d.sites.map((x) => x.host), ['127.0.0.1.invalid-test', 'example.org'].filter(mk.validHost));
  assert.equal(d.sites.at(-1)!.rank.rank, 5);
});
