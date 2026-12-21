// SEO slice: crawler, page analyzer, report, audit stream route and Search Console helpers.
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { startFixture } from './fixture-site.ts';
import type { Report } from '../core/analyze.ts';
import type { Progress } from '../server/crawl.ts';

// The crawler reads this when it loads, so set it before the dynamic import.
process.env.ZOOMLY_ALLOW_PRIVATE = '1';
const { auditSite } = await import('../server/crawl.ts');

let fx: Awaited<ReturnType<typeof startFixture>>;
let base = '';
let r: Report;
const progress: Progress[] = [];
const ids = (url: string) => r.pages.find((p) => p.url === base + url)?.issues || [];
const has = (id: string) => r.issues.find((i) => i.id === id);

before(async () => {
  fx = await startFixture();
  base = `http://127.0.0.1:${fx.port}`;
  r = await auditSite(base, { maxPages: 50, onProgress: (p) => progress.push(p) });
});
after(() => fx?.server.close());

describe('site audit crawl', () => {
  test('crawls all reachable pages, skips robots-disallowed', () => {
    const urls = r.pages.map((p) => p.url.replace(base, '')).sort();
    assert.ok(urls.includes('/blog/v60-guide') && urls.includes('/team') && urls.includes('/menu/latte'));
    assert.ok(!urls.some((u) => u.startsWith('/admin')), 'admin should be blocked by robots.txt');
  });
  test('reports progress', () => assert.ok(progress.length >= r.pages.length - 1));
  test('finds robots.txt and sitemap', () => { assert.equal(r.robots, true); assert.equal(r.sitemap, true); });
  test('not https flagged', () => assert.ok(has('not_https')));
  test('404 page and broken link', () => { assert.ok(ids('/blog/missing-post').includes('http_error')); assert.ok(ids('/blog').includes('broken_link')); });
  test('missing title + desc on contact', () => { assert.ok(ids('/contact').includes('title_missing')); assert.ok(ids('/contact').includes('desc_missing')); });
  test('duplicate title/desc', () => { assert.ok(ids('/menu/espresso').includes('title_duplicate')); assert.ok(ids('/').includes('desc_duplicate')); });
  test('title too long / short', () => { assert.ok(ids('/menu/latte').includes('title_long')); assert.ok(ids('/menu').includes('title_short')); });
  test('h1 missing and multiple', () => { assert.ok(ids('/menu/latte').includes('h1_missing')); assert.ok(ids('/about').includes('multiple_h1')); });
  test('noindex', () => assert.ok(ids('/team').includes('noindex')));
  test('alt text', () => assert.ok(ids('/').includes('img_alt')));
  test('thin content', () => assert.ok(ids('/menu/espresso').includes('thin_content')));
  test('viewport + lang', () => { assert.ok(ids('/blog/v60-guide').includes('viewport_missing')); assert.ok(ids('/blog/v60-guide').includes('lang_missing')); });
  test('slow page', () => assert.ok(ids('/about').includes('slow_page')));
  test('home is clean on canonical/og/schema', () => { const i = ids('/'); assert.ok(!i.includes('canonical_missing') && !i.includes('og_missing') && !i.includes('schema_missing')); });
  test('health is a sane number', () => assert.ok(r.health > 0 && r.health < 100, String(r.health)));
  test('redirect recorded once, no duplicate pages', () => {
    const urls = r.pages.map((p) => p.url);
    assert.equal(new Set(urls).size, urls.length, 'duplicate page rows');
    const red = r.issues.find((i) => i.id === 'redirect');
    assert.ok(red && red.pages.some((p) => p.url.endsWith('/old-offers') || p.detail.includes('/menu')));
  });
  test('report totals add up', () => {
    // Was a console summary line in v0.1; checked here instead.
    assert.equal(r.pagesCrawled, r.pages.length);
    const sum = { error: 0, warning: 0, notice: 0 };
    for (const g of r.issues) sum[g.sev] += g.pages.length;
    assert.deepEqual(r.counts, sum);
  });
});

describe('audit route', () => {
  test('streams NDJSON progress then the report', async () => {
    const { POST } = await import('../app/api/audit/route.api.ts');
    const res = await POST(new Request('http://x/api/audit', { method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': '203.0.113.9' }, body: JSON.stringify({ url: base, maxPages: 3 }) }));
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type') || '', /application\/x-ndjson/);
    assert.equal(res.headers.get('cache-control'), 'no-store');
    assert.equal(res.headers.get('x-accel-buffering'), 'no');
    const lines = (await res.text()).trim().split('\n').map((l) => JSON.parse(l));
    assert.ok(lines.length >= 2);
    assert.ok(lines.slice(0, -1).every((l) => l.type === 'progress' && typeof l.crawled === 'number' && l.max === 3));
    const last = lines[lines.length - 1];
    assert.equal(last.type, 'result'); assert.ok(last.report.pagesCrawled <= 3);
  });
  test('bad address ends with an error line, bad body is a 400', async () => {
    const { POST } = await import('../app/api/audit/route.api.ts');
    const res = await POST(new Request('http://x/api/audit', { method: 'POST', body: JSON.stringify({ url: 'http://' }) }));
    const lines = (await res.text()).trim().split('\n').map((l) => JSON.parse(l));
    assert.equal(lines.at(-1).type, 'error'); assert.ok(lines.at(-1).error);
    const bad = await POST(new Request('http://x/api/audit', { method: 'POST', body: '{nope' }));
    assert.equal(bad.status, 400);
  });
});

describe('page analyzer', () => {
  test('mixed content and redirect on an https page', async () => {
    const { parseHTML } = await import('linkedom');
    const { analyzePage, buildReport } = await import('../core/analyze.ts');
    const { document } = parseHTML('<html lang="en"><head><title>A page title that is long enough to pass</title></head><body><h1>Hi</h1><img src="http://cdn.test/a.jpg" alt="a"></body></html>');
    const p = analyzePage(document as unknown as Document, { url: 'https://site.test/a', finalUrl: 'https://site.test/b', status: 200, ms: 10, bytes: 100 });
    const got = p.issues.map((i) => i.id);
    assert.ok(got.includes('mixed_content') && got.includes('redirect') && got.includes('viewport_missing'));
    assert.equal(p.url, 'https://site.test/b'); assert.equal(p.requested, 'https://site.test/a');
    const rep = buildReport([p], { start: p.url, https: true, robots: true, sitemap: true });
    assert.equal(rep.issues[0].sev, 'error');
  });
});

describe('search console', () => {
  test('auth URL, sealed session cookie and logout', async () => {
    process.env.GOOGLE_CLIENT_ID = 'cid'; process.env.GOOGLE_CLIENT_SECRET = 'sec'; process.env.SESSION_SECRET = 'a-test-secret-of-32-characters!!';
    const gsc = await import('../server/gsc.ts');
    const req = new Request('http://app.test/api/gsc-auth');
    assert.equal(gsc.configured(), true);
    const { url, state } = gsc.authUrl(req);
    const u = new URL(url);
    assert.equal(u.searchParams.get('redirect_uri'), 'http://app.test/api/gsc-callback');
    assert.equal(u.searchParams.get('scope'), 'https://www.googleapis.com/auth/webmasters.readonly');
    assert.equal(u.searchParams.get('state'), state);
    const set = gsc.sessionCookie(req, { rt: 'r', at: 'a', exp: 1 });
    const val = set.split(';')[0];
    assert.deepEqual(gsc.readSession(new Request('http://app.test/', { headers: { cookie: val } })), { rt: 'r', at: 'a', exp: 1 });
    assert.equal(gsc.readSession(new Request('http://app.test/', { headers: { cookie: 'zoomly_gsc=tampered' } })), null);
    assert.match(gsc.clearCookie(req), /zoomly_gsc=; .*Max-Age=0/);
  });
  test('auth redirects with the state cookie; callback rejects a wrong state with a readable message cookie', async () => {
    const auth = await import('../app/api/gsc-auth/route.api.ts');
    const a = auth.GET(new Request('http://app.test/api/gsc-auth'));
    assert.equal(a.status, 302);
    assert.match(a.headers.get('location') || '', /^https:\/\/accounts\.google\.com\//);
    assert.match(a.headers.get('set-cookie') || '', /zoomly_state=\w+; Path=\/; HttpOnly/);
    const cb = await import('../app/api/gsc-callback/route.api.ts');
    const res = await cb.GET(new Request('http://app.test/api/gsc-callback?code=x&state=bad', { headers: { cookie: 'zoomly_state=good' } }));
    assert.equal(res.status, 302); assert.equal(res.headers.get('location'), '/#search-console');
    const cookies = res.headers.getSetCookie();
    assert.equal(cookies.length, 2);
    assert.ok(cookies.some((c) => c.startsWith('zoomly_state=;') && c.includes('Max-Age=0')));
    const msg = cookies.find((c) => c.startsWith('zoomly_msg='));
    assert.ok(msg && !msg.includes('HttpOnly') && decodeURIComponent(msg.split(';')[0].slice(11)) === 'Sign-in expired, please try again');
  });
  test('gsc-data needs a session; health answers ok', async () => {
    const data = await import('../app/api/gsc-data/route.api.ts');
    const res = await data.GET(new Request('http://app.test/api/gsc-data'));
    assert.equal(res.status, 401);
    const health = await import('../app/api/health/route.api.ts');
    assert.deepEqual(await health.GET().json(), { ok: true });
  });
});
