import { scanLocal } from '../../../server/local.ts';
import { json, rateLimit, readJson } from '../../../server/http.ts';

// POST {website} -> {at, site, pages:[{url, text, telLinks, schemas}]}
export const runtime = 'nodejs';
export const maxDuration = 60;
export const dynamic = 'force-dynamic';

export async function POST(req: Request): Promise<Response> {
  const limited = rateLimit(req, 'local-scan', 30, 'ZOOMLY_LOCAL_HOURLY_LIMIT');
  if (limited) return limited;
  let b: { website?: unknown }; try { b = await readJson(req); } catch { return json(400, { error: 'Bad request' }); }
  try { return json(200, await scanLocal(String(b.website || ''))); }
  catch (e) {
    const msg = (e as Error).message || '';
    return json(400, { error: /fetch failed/.test(msg) ? 'Could not open the website' : msg || 'Check failed' });
  }
}

export function GET(): Response {
  return json(405, { error: 'Use POST' });
}
