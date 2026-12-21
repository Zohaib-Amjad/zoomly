import { configured, listSites, readSession, report, sessionCookie, type GscError } from '../../../server/gsc.ts';
import { json, query } from '../../../server/http.ts';

export const runtime = 'nodejs';
export const maxDuration = 60;
export const dynamic = 'force-dynamic';

// GET ?site=...&days=28  (no site -> list of sites)
export async function GET(req: Request): Promise<Response> {
  if (!configured()) return json(501, { error: 'Search Console is not set up on this server yet' });
  const s = readSession(req);
  if (!s) return json(401, { error: 'Not connected' });
  const q = query(req);
  try {
    if (q.site) {
      const [data, ns] = await report(s, q.site, Math.min(Math.max(+q.days || 28, 1), 480));
      return json(200, data, ns ? { 'set-cookie': sessionCookie(req, ns) } : {});
    }
    const [sites, ns] = await listSites(s);
    return json(200, { sites }, ns ? { 'set-cookie': sessionCookie(req, ns) } : {});
  } catch (e) {
    const err = e as GscError;
    return json(err.code === 401 ? 401 : 502, { error: err.message });
  }
}
