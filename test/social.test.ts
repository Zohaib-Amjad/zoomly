import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as so from '../core/social.ts';
import type { Post } from '../core/social.ts';

test('social: reads a Meta export with a title line and quoted text', () => {
  const csv = 'Post performance export\nPost ID,Page name,Description,Publish time,Post type,Reach,Reactions,Comments,Shares,Link clicks\n1,Shop,"New menu, out now\nCome try it",12/01/2026 14:05,Photo,1000,40,5,5,10\n2,Shop,Weekend hours,12/02/2026 09:10,Status,500,5,0,0,0\nTotal,,,,,1500,45,5,5,10\n';
  const r = so.readPosts(csv, 'facebook.csv');
  assert.equal(r.platform, 'Facebook');
  assert.equal(r.posts.length, 2, 'total row skipped');
  assert.equal(r.posts[0].text, 'New menu, out now\nCome try it');
  assert.equal(r.posts[0].engagements, 60);
  assert.equal(r.posts[0].reach, 1000);
  assert.equal(new Date(r.posts[0].date).getHours(), 14);
  assert.ok(so.readPosts('a,b\n1,2', 'x.csv').error);
});

test('social: summary, best day and time', () => {
  const mk = (d: string, imp: number, eng: number, platform = 'LinkedIn'): Post => ({ date: new Date(d).toISOString(), platform, text: d, link: '', type: '', impressions: imp, reach: null, likes: null, comments: null, shares: null, saves: null, clicks: null, engagements: eng });
  const posts = [mk('2026-11-02T10:00', 1000, 100), mk('2026-11-09T10:30', 1000, 80), mk('2026-11-04T20:00', 1000, 10), mk('2026-11-11T20:00', 1000, 20), mk('2026-11-05T20:00', 500, 5, 'X')];
  const s = so.socialSummary(posts);
  assert.equal(s.posts, 5); assert.equal(s.impressions, 4500); assert.equal(s.engagements, 215);
  assert.ok(Math.abs((s.rate as number) - 215 / 4500) < 1e-9);
  assert.equal(s.bestDay?.label, 'Monday'); assert.ok(Math.abs((s.bestDay?.rate as number) - 0.09) < 1e-9);
  assert.equal(s.bestHour?.label, '09:00 to 12:00');
  assert.equal(s.platforms[0].name, 'LinkedIn'); assert.equal(s.platforms[0].posts, 4);
  assert.equal(s.top[0].text, '2026-11-02T10:00');
  assert.deepEqual(so.mergePosts(posts, posts).length, 5);
  assert.equal(so.socialSummary(posts, { days: 2, now: Date.parse('2026-11-12T00:00') }).posts, 1);
});

test('social: caption checks', () => {
  const x = so.checkCaption('Big news today! ' + 'a'.repeat(250) + ' https://example.com/a-very-long-link-that-is-shortened #one #two #three', 'X');
  const ok = Object.fromEntries(x.checks.map((c) => [c.id, c.ok]));
  assert.equal(ok.length, false); assert.equal(ok.tags, false); assert.equal(x.tags, 3);
  const ig = so.checkCaption('Our new menu is here.\nWhat will you try first? https://shop.test', 'Instagram');
  const ok2 = Object.fromEntries(ig.checks.map((c) => [c.id, c.ok]));
  assert.ok(ok2.length && ok2.hook && ok2.ask && !ok2.links);
  assert.ok(so.planCsv([{ date: '2026-12-20', platform: 'X', status: 'Idea', text: 'He said "hi"' }]).includes('"He said ""hi"""'));
});
