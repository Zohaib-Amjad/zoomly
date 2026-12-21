// Builds the static preview page (no server) into dist-preview/.
// Same screens as the full app; anything that needs the server (site crawl, Google sign-in,
// competitor lookups, website scans, news search) says so on the page. No sample data.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';

const root = new URL('../', import.meta.url);
const built = new URL('dist-preview-build/', root);
const out = new URL('dist-preview/', root);
fs.rmSync(built, { recursive: true, force: true });
execFileSync(process.execPath, ['node_modules/next/dist/bin/next', 'build'], { cwd: root, stdio: 'inherit', env: { ...process.env, ZOOMLY_PREVIEW: '1' } });
fs.rmSync(out, { recursive: true, force: true });
fs.cpSync(built, out, { recursive: true });
// Only the page itself and its scripts and styles are needed. The artifact host reserves names that
// start with "_", so the build-info files are dropped and the _next folder is renamed to assets.
const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? walk(new URL(d.name + '/', dir)) : [new URL(d.name, dir)]));
for (const f of walk(out)) {
  const name = f.pathname.split('/').pop();
  if (name.startsWith('_') || name.endsWith('.txt') || name === '404.html') fs.rmSync(f);
}
fs.rmSync(new URL('_not-found/', out), { recursive: true, force: true });
fs.renameSync(new URL('_next/', out), new URL('assets/', out));
for (const f of walk(out)) {
  if (!/\.(html|js|css)$/.test(f.pathname)) continue;
  const text = fs.readFileSync(f, 'utf8');
  const next = text.replace(/(?<![A-Za-z0-9_'])_next\//g, 'assets/');
  if (next !== text) fs.writeFileSync(f, next);
}
const leftover = walk(out).filter((f) => f.pathname.slice(out.pathname.length).split('/').some((seg) => seg.startsWith('_')));
if (leftover.length) throw new Error('Names starting with _ are left: ' + leftover.map((f) => f.pathname).join(', '));
const html = fs.readFileSync(new URL('index.html', out), 'utf8');
const absolute = html.match(/(?:src|href)="\/(?!\/)[^"]*"/g);
if (absolute) throw new Error('Absolute paths left in index.html: ' + absolute.join(', '));
console.log('preview built in dist-preview/');
