import { clearCookie } from '../../../server/gsc.ts';
import { json } from '../../../server/http.ts';

export const runtime = 'nodejs';
export const maxDuration = 10;
export const dynamic = 'force-dynamic';

// POST -> forgets the Google session cookie.
export function POST(req: Request): Response {
  return json(200, { ok: true }, { 'set-cookie': clearCookie(req) });
}
