import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as pr from '../core/pr.ts';
import { findMentions } from '../server/pr.ts';

const RSS = `<?xml version="1.0"?><rss><channel><item><title>Acme Tools raises $5m - Tech Daily</title><link>https://news.google.com/rss/articles/abc</link><pubDate>Tue, 15 Dec 2026 10:00:00 GMT</pubDate><source url="https://www.techdaily.test">Tech Daily</source></item><item><title><![CDATA[Why Acme Tools &amp; others matter - Biz Weekly]]></title><link>https://news.google.com/rss/articles/def</link><pubDate>Mon, 14 Dec 2026 08:00:00 GMT</pubDate><source url="https://bizweekly.test">Biz Weekly</source></item></channel></rss>`;
const GD = { articles: [{ url: 'https://paper.test/a', title: 'Acme Tools opens office', seendate: '20261216T120000Z', domain: 'paper.test', language: 'English', sourcecountry: 'Pakistan' }, { url: 'https://paper.test/b', title: 'Acme Tools Opens Office', seendate: '20261216T110000Z', domain: 'paper.test' }, { url: 'https://other.test/c', title: 'Weather today', seendate: '20261216T100000Z', domain: 'other.test' }] };

test('pr: reads Google News and GDELT, keeps real mentions', () => {
  const r = pr.parseRss(RSS);
  assert.equal(r.length, 2); assert.equal(r[0].title, 'Acme Tools raises $5m'); assert.equal(r[0].source, 'Tech Daily'); assert.equal(r[0].domain, 'techdaily.test');
  assert.equal(r[1].title, 'Why Acme Tools & others matter'); assert.equal(r[0].date, '2026-12-15T10:00:00.000Z');
  const g = pr.parseGdelt(GD);
  assert.equal(g[0].date, '2026-12-16T12:00:00Z'); assert.equal(g[0].country, 'Pakistan');
  const c = pr.cleanMentions([...g, ...r], 'Acme Tools');
  assert.equal(c.length, 3); assert.equal(c[0].url, 'https://paper.test/a');
  assert.equal(pr.cleanMentions([...g, ...r], 'Acme Tools', ['office']).length, 2);
  assert.equal(pr.parseGdelt({}).length, 0);
});

test('pr: share of voice, outlets to pitch, new mentions', () => {
  const now = Date.parse('2026-12-17T00:00:00Z');
  const m = (title: string, url: string, date: string, source: string, domain: string): pr.Mention => ({ title, url, date, source, domain, via: '' });
  const me = [m('a', 'https://x.test/1', '2026-12-16T00:00:00Z', 'X News', 'x.test'), m('b', 'https://x.test/2', '2026-12-10T00:00:00Z', 'X News', 'x.test'), m('old', 'https://x.test/3', '2026-10-01T00:00:00Z', 'X News', 'x.test')];
  const rival = [m('c', 'https://y.test/1', '2026-12-15T00:00:00Z', 'Y Times', 'y.test'), m('d', 'https://x.test/9', '2026-12-15T00:00:00Z', 'X News', 'x.test')];
  const s = pr.prSummary([{ name: 'Me', mentions: me }, { name: 'Rival', mentions: rival }], { days: 30, now });
  assert.equal(s.count, 2); assert.equal(s.share[0].share, 0.5); assert.equal(s.share[1].count, 2);
  assert.deepEqual(s.outlets, [{ name: 'X News', n: 2 }]);
  assert.equal(s.targets.length, 1); assert.equal(s.targets[0].outlet, 'Y Times'); assert.deepEqual(s.targets[0].about, ['Rival']);
  assert.deepEqual(s.byDay.map((d) => d.day), ['2026-12-10', '2026-12-16']);
  assert.deepEqual(pr.newSince(me.slice(1), me).map((a) => a.url), ['https://x.test/1']);
  const e = pr.prSummary([{ name: 'Me', mentions: [] }], { days: 7, now });
  assert.equal(e.count, 0); assert.equal(e.share[0].share, 0);
});

test('pr: preview list keeps only https links in JSON', () => {
  const l = pr.parsePreviewList('Here you go:\n[{"title":"A","url":"https://a.test/x","source":"A Daily","date":"2026-12-12"},{"title":"B","url":"http://b.test"},{"title":"C","url":"javascript:alert(1)"}]');
  assert.equal(l.length, 1); assert.equal(l[0].domain, 'a.test'); assert.equal(l[0].date, '2026-12-12T00:00:00.000Z');
  assert.deepEqual(pr.parsePreviewList('no list'), []); assert.deepEqual(pr.parsePreviewList('[broken'), []);
});

test('pr: finds mentions from both sources and reports a failed source', async () => {
  const fake = async (url: string) => {
    if (url.includes('gdeltproject')) return url.includes('Rival') ? { ok: false, status: 429, text: async () => '' } : { ok: true, text: async () => JSON.stringify(GD) };
    return { ok: true, text: async () => (url.includes('Acme') ? RSS : '<rss></rss>') };
  };
  const r = await findMentions(['Acme Tools', 'Rival'], { days: 30, fetch: fake, gapMs: 0 });
  assert.equal(r[0].mentions.length, 3); assert.deepEqual(r[0].errors, []);
  assert.equal(r[1].mentions.length, 0); assert.deepEqual(r[1].errors, ['GDELT is busy right now, try again in a minute']);
  const seen = await new Promise<string>((res) => { void findMentions(['Q'], { fetch: async (u) => { res(u); return { ok: true, text: async () => '{}' }; }, gapMs: 0 }); });
  assert.ok(decodeURIComponent(seen.replace(/\+/g, ' ')).includes('"Q"'));
});
