import { authUrl, configured } from '../../../server/gsc.ts';
import { cookie, json } from '../../../server/http.ts';

export const runtime = 'nodejs';
export const maxDuration = 10;
export const dynamic = 'force-dynamic';

// GET -> 302 to Google's consent screen, with a short-lived state cookie.
export function GET(req: Request): Response {
  if (!configured()) return json(501, { error: 'Search Console is not set up on this server yet' });
  const { url, state } = authUrl(req);
  const headers = new Headers({ location: url, 'cache-control': 'no-store' });
  headers.append('set-cookie', cookie('zoomly_state', state, req, 600));
  return new Response(null, { status: 302, headers });
}
