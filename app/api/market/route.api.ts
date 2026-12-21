// POST {sites:["you.com","rival.com",...]} -> {at, sites:[{host, rank, scan}]}
import { marketSnapshot } from '../../../server/market.ts';
import { json, rateLimit, readJson } from '../../../server/http.ts';

export const runtime = 'nodejs';
export const maxDuration = 120;
export const dynamic = 'force-dynamic';

export async function POST(req: Request): Promise<Response> {
  // Same per-visitor cap and env var as before; keep the old wording of the message.
  if (rateLimit(req, 'market', 30, 'ZOOMLY_MARKET_HOURLY_LIMIT')) return json(429, { error: 'Too many comparisons this hour. Try again later.' });
  let body: { sites?: unknown };
  try { body = await readJson(req); } catch { return json(400, { error: 'Bad request' }); }
  try {
    return json(200, await marketSnapshot(Array.isArray(body.sites) ? body.sites : []));
  } catch (e) {
    return json(400, { error: (e as Error).message || 'Comparison failed' });
  }
}

export function GET(): Response {
  return json(405, { error: 'POST only' });
}
