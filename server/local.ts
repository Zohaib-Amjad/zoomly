// Local toolkit, server side: read a business website's home and contact pages for name, phone,
// address and LocalBusiness structured data. Free: it only fetches the site itself.
import { get } from './crawl.ts';
import { localSchemas, pageText, type LocalScan, type ScanPage } from '../core/local.ts';
import { cleanHost, validHost } from '../core/market.ts';

const WANT = /contact|about|location|locations|find-us|visit|store|branches|reach/i;

function readPage(url: string, html: string): ScanPage {
  const tel = [...html.matchAll(/href=["']tel:([^"']+)/gi)].map((m) => { try { return decodeURIComponent(m[1]); } catch { return m[1]; } });
  return { url, text: pageText(html).slice(0, 200000), telLinks: tel, schemas: localSchemas(html) };
}

// input: a host, or for local tests a full base URL.
export async function scanLocal(input: string): Promise<LocalScan> {
  let base: string;
  if (/^https?:\/\//i.test(input)) base = input.replace(/\/+$/, '');
  else { const h = cleanHost(input); if (!validHost(h)) throw new Error('Add your website, like example.com'); base = 'https://' + h; }
  const home = await get(base + '/');
  if (home.error || home.status >= 400) throw new Error(home.error || `Home page answered ${home.status}`);
  const origin = new URL(home.finalUrl).origin;
  const links = [...new Set([...home.body.matchAll(/<a\b[^>]*href=["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi)]
    .filter((m) => WANT.test(m[1]) || WANT.test(m[2].replace(/<[^>]+>/g, '')))
    .map((m) => { try { return new URL(m[1], home.finalUrl); } catch { return null; } })
    .filter((u): u is URL => !!u && u.origin === origin && /^https?:$/.test(u.protocol))
    .map((u) => { u.hash = ''; return u.toString(); }))].filter((u) => u !== home.finalUrl).slice(0, 4);
  const pages = [readPage(home.finalUrl, home.body)];
  for (const u of links) {
    const r = await get(u).catch(() => null);
    if (r && r.status < 400 && r.body) pages.push(readPage(r.finalUrl, r.body));
  }
  return { at: new Date().toISOString(), site: origin, pages };
}
