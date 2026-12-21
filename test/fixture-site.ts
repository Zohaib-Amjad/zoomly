// A small test website with known SEO problems, for the crawler and scanner tests. Test-only.
import http from 'node:http';
import type { AddressInfo } from 'node:net';
const lorem = (n: number) => Array.from({ length: n }, (_, i) => ['coffee', 'roast', 'beans', 'brew', 'fresh', 'karachi', 'delivery', 'blend'][i % 8]).join(' ');
type PageOpts = { title?: string; desc?: string; h1?: string; body?: string; extra?: string; head?: string; lang?: string; viewport?: boolean };
const page = ({ title, desc, h1 = 'Heading', body = lorem(400), extra = '', head = '', lang = 'en', viewport = true }: PageOpts) =>
  `<!DOCTYPE html><html${lang ? ` lang="${lang}"` : ''}><head><meta charset="utf-8">${title !== undefined ? `<title>${title}</title>` : ''}${desc ? `<meta name="description" content="${desc}">` : ''}${viewport ? '<meta name="viewport" content="width=device-width, initial-scale=1">' : ''}${head}</head>
  <body><nav><a href="/">Home</a> <a href="/menu">Menu</a> <a href="/about">About</a> <a href="/blog">Blog</a> <a href="/contact">Contact</a> <a href="/old-offers">Offers</a></nav>
  ${h1 ? `<h1>${h1}</h1>` : ''}<p>${body}</p>${extra}<a href="https://instagram.com/beanhouse">Instagram</a></body></html>`;
const good = '<link rel="canonical" href="REPLACE"><meta property="og:title" content="x"><meta property="og:image" content="/og.png"><script type="application/ld+json">{"@type":"Organization"}</script>';
const pages: Record<string, () => string> = {
  '/': () => page({ title: 'Bean House Coffee Roasters in Karachi | Fresh Beans', desc: 'Freshly roasted coffee beans delivered across Karachi. Single origin and house blends, roasted every week.', h1: 'Fresh coffee, roasted in Karachi', head: good.replace('REPLACE', '/'), extra: '<img src="/a.jpg" alt="Roaster"><img src="/b.jpg">' }),
  '/menu': () => page({ title: 'Menu', desc: 'Our menu.', h1: 'Menu', extra: '<img src="/c.jpg"><a href="/menu/espresso">Espresso</a><a href="/menu/latte">Latte</a>' }),
  '/menu/espresso': () => page({ title: 'Bean House Coffee Roasters in Karachi | Fresh Beans', desc: 'Freshly roasted coffee beans delivered across Karachi. Single origin and house blends, roasted every week.', h1: 'Espresso', body: lorem(90) }),
  '/menu/latte': () => page({ title: 'Latte at Bean House, smooth and creamy with fresh milk every day of the week', h1: '', body: lorem(120) }),
  '/about': () => page({ title: 'About Bean House: our story, our roastery and our team', desc: 'How a small Karachi roastery started, who roasts your coffee, and what we believe about sourcing beans fairly.', h1: 'About us', extra: '<h1>Our team</h1><a href="/team">Team</a>' }),
  '/team': () => page({ title: 'Meet the Bean House team of roasters and baristas', desc: 'The people behind every cup: roasters, baristas and the delivery crew who bring fresh coffee to your door.', head: '<meta name="robots" content="noindex">' }),
  '/blog': () => page({ title: 'Bean House blog: brewing guides and coffee stories', desc: 'Brewing guides, origin stories and tips for making better coffee at home with fresh beans from Karachi.', h1: 'Blog', extra: '<a href="/blog/v60-guide">V60 guide</a><a href="/blog/missing-post">Old post</a>' }),
  '/blog/v60-guide': () => page({ title: 'How to brew coffee with a V60, step by step at home', desc: 'A simple V60 pour-over recipe with grind size, water temperature and timing, so your coffee tastes sweet and clear.', h1: 'V60 guide', lang: '', viewport: false, extra: '<img src="http://cdn.example.com/v60.jpg" alt="V60">' }),
  '/contact': () => page({ title: '', desc: '', h1: 'Contact', body: lorem(40) }),
};
const handler: http.RequestListener = (req, res) => {
  const p = (req.url || '/').split('?')[0];
  if (p === '/robots.txt') { res.writeHead(200, { 'content-type': 'text/plain' }); return res.end('User-agent: *\nDisallow: /admin\nSitemap: http://' + req.headers.host + '/sitemap.xml\n'); }
  if (p === '/sitemap.xml') { res.writeHead(200, { 'content-type': 'application/xml' }); return res.end(`<?xml version="1.0"?><urlset><url><loc>http://${req.headers.host}/</loc></url><url><loc>http://${req.headers.host}/blog/v60-guide</loc></url><url><loc>http://${req.headers.host}/admin/secret</loc></url></urlset>`); }
  if (p === '/old-offers') { res.writeHead(301, { location: '/menu' }); return res.end(); }
  if (p === '/admin/secret') { res.writeHead(200, { 'content-type': 'text/html' }); return res.end('should not be crawled'); }
  const fn = pages[p];
  if (!fn) { res.writeHead(404, { 'content-type': 'text/html' }); return res.end('<html><head><title>Not found</title></head><body>Not found</body></html>'); }
  const delay = p === '/about' ? 1700 : 5;
  setTimeout(() => { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); res.end(fn()); }, delay);
};
/** Starts a fresh fixture server. Each call gets its own server, so several test files can run at once. */
export function startFixture(port = 0): Promise<{ server: http.Server; port: number }> {
  const server = http.createServer(handler);
  return new Promise((ok) => server.listen(port, '127.0.0.1', () => ok({ server, port: (server.address() as AddressInfo).port })));
}
if (process.argv[1]?.endsWith('fixture-site.ts')) startFixture(Number(process.argv[2]) || 4100).then(({ port }) => console.log('fixture on', port));
