import { findMentions } from '../../../server/pr.ts';
import { json, readJson, rateLimit, clean } from '../../../server/http.ts';

export const runtime = 'nodejs';
export const maxDuration = 60;
export const dynamic = 'force-dynamic';

type Body = { brand?: unknown; competitors?: unknown; days?: unknown; exclude?: unknown };

// POST {brand, competitors[], days, exclude[]} -> {at, days, names:[{name, mentions, errors}]}
export async function POST(req: Request): Promise<Response> {
  const limited = rateLimit(req, 'pr', 20, 'ZOOMLY_PR_HOURLY_LIMIT');
  if (limited) return limited;
  let b: Body; try { b = await readJson<Body>(req); } catch { return json(400, { error: 'Bad request' }); }
  const brand = clean(b.brand);
  if (brand.length < 2) return json(400, { error: 'Add your brand name' });
  const comps = [...new Set((Array.isArray(b.competitors) ? b.competitors : []).map((x) => clean(x)).filter((x) => x.length >= 2 && x !== brand))].slice(0, 3);
  const days = [7, 30, 90].includes(Number(b.days)) ? Number(b.days) : 30;
  const exclude = (Array.isArray(b.exclude) ? b.exclude : []).map((x) => clean(x)).filter(Boolean).slice(0, 10);
  const names = await findMentions([brand, ...comps], { days, exclude });
  if (names.every((n) => !n.mentions.length && n.errors.length >= 2)) return json(502, { error: 'The news sources could not be reached. Try again in a minute.', names });
  return json(200, { at: new Date().toISOString(), days, names });
}

export async function GET(): Promise<Response> {
  return json(405, { error: 'Use POST' });
}
