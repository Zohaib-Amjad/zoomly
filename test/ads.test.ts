import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as ad from '../core/ads.ts';

test('ads: Keyword Planner file (UTF-16, title lines)', () => {
  const txt = 'Keyword Stats 2026-12-17 at 10_00_00\nAll locations\nKeyword\tCurrency\tAvg. monthly searches\tCompetition\tCompetition (indexed value)\tTop of page bid (low range)\tTop of page bid (high range)\nseo tool\tUSD\t1,000\tHigh\t80\t1.20\t4.50\nfree seo audit\tUSD\t500\tLow\t20\t0.40\t1.00\nrare phrase\tUSD\t10\tHigh\t90\t2.00\t9.00\n';
  const bytes = new Uint8Array([0xff, 0xfe, ...new Uint8Array(new Uint16Array([...txt].map((c) => c.charCodeAt(0))).buffer)]);
  const r = ad.readKeywordPlanner(ad.decodeFile(bytes.buffer));
  assert.ok(r.keywords);
  assert.equal(r.keywords.length, 3);
  assert.deepEqual(r.keywords[0], { keyword: 'seo tool', volume: 1000, competition: 'High', index: 80, bidLow: 1.2, bidHigh: 4.5, currency: 'USD' });
  const p = ad.keywordPicks(r.keywords, { gsc: { queries: [{ key: 'seo tool', position: 2.1, clicks: 50, impressions: 900 }] } });
  assert.equal(p[0].keyword, 'free seo audit');
  assert.equal(p.find((k) => k.keyword === 'seo tool')?.advice, 'organic');
  assert.equal(p.at(-1)?.advice, 'skip');
  assert.ok(ad.readKeywordPlanner('a,b\n1,2').error);
});

test('ads: campaign report and wasted spend', () => {
  const csv = 'Campaign performance\n"Dec 1, 2026 - Dec 16, 2026"\nCampaign,Impr.,Clicks,Cost,Conversions,Conv. value\nBrand,10000,500,"1,000.00",50,5000\nGeneric,20000,40,600.00,0,0\nTotal: Account,30000,540,"1,600.00",50,5000\n';
  const r = ad.readCampaigns(csv);
  assert.ok(r.campaigns);
  assert.equal(r.campaigns.length, 2);
  const s = ad.campaignSummary(r.campaigns);
  assert.equal(s.cost, 1600); assert.equal(s.conversions, 50); assert.equal(s.cpa, 32);
  assert.ok(Math.abs((s.roas as number) - 5000 / 1600) < 1e-9); assert.equal(s.wasted, 600);
  assert.equal(s.rows.find((x) => x.campaign === 'Generic')?.flag, 'Spending with no conversions');
  const meta = ad.readCampaigns('Campaign name,Amount spent (PKR),Link clicks,Results,Impressions\nWinter,"25,000",300,12,40000\n');
  assert.ok(meta.campaigns);
  assert.equal(meta.campaigns[0].cost, 25000); assert.equal(meta.campaigns[0].currency, 'PKR');
});

test('ads: ad checks, library links and tagged links', () => {
  const c = Object.fromEntries(ad.checkGoogleAd({ headlines: ['Free SEO Audit Tool', 'Check Your Site In Minutes', 'FREE SEO REPORT FOR EVERY SITE TODAY!'], descriptions: ['Find and fix site problems.', 'x'.repeat(95)], keyword: 'seo audit' }).map((x) => [x.id, x.ok]));
  assert.ok(c.count_h && c.count_d && c.keyword && c.unique);
  assert.ok(!c.len_h && !c.len_d && !c.caps && !c.excl);
  const l = ad.adLibraryLinks('https://www.Rival.com/shop');
  assert.ok(l.google.endsWith('domain=rival.com')); assert.ok(l.meta.includes('q=rival'));
  assert.equal(ad.utmLink('shop.test/offer?x=1', { source: 'Google', medium: 'cpc', campaign: 'Winter Sale' }), 'https://shop.test/offer?x=1&utm_source=google&utm_medium=cpc&utm_campaign=winter_sale');
  assert.equal(ad.utmLink('javascript:alert(1)', { source: 'a', medium: 'b', campaign: 'c' }), '');
  assert.deepEqual(ad.paidGaps({ queries: [{ key: 'a', position: 14, impressions: 50, clicks: 0 }, { key: 'b', position: 3, impressions: 900, clicks: 0 }, { key: 'c', position: 30, impressions: 5, clicks: 0 }] }).map((q) => q.key), ['a']);
});
