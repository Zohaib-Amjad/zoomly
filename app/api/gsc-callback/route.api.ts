import { exchangeCode, sessionCookie } from '../../../server/gsc.ts';
import { cookie, cookies, query } from '../../../server/http.ts';

export const runtime = 'nodejs';
export const maxDuration = 30;
export const dynamic = 'force-dynamic';

const redirect = (setCookies: string[]): Response => {
  const headers = new Headers({ location: '/#search-console', 'cache-control': 'no-store' });
  for (const c of setCookies) headers.append('set-cookie', c);
  return new Response(null, { status: 302, headers });
};

// GET ?code&state from Google -> stores the sealed session cookie and goes back to the Search Console screen.
// On failure the page reads the short zoomly_msg cookie (not HttpOnly) and shows it.
export async function GET(req: Request): Promise<Response> {
  const q = query(req);
  const back = (msg: string) => redirect([cookie('zoomly_state', '', req, 0), ...(msg ? [cookie('zoomly_msg', msg, req, 60, false)] : [])]);
  if (q.error) return back('Google sign-in was cancelled');
  if (!q.state || q.state !== cookies(req).zoomly_state) return back('Sign-in expired, please try again');
  try {
    const s = await exchangeCode(req, q.code || '');
    return redirect([sessionCookie(req, s), cookie('zoomly_state', '', req, 0)]);
  } catch (e) { return back((e as Error).message); }
}
