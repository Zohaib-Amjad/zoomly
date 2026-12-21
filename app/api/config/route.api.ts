import { configured, readSession } from '../../../server/gsc.ts';
import { configuredEngines } from '../../../server/ai.ts';
import { json } from '../../../server/http.ts';

export const runtime = 'nodejs';
export const maxDuration = 10;
export const dynamic = 'force-dynamic';

// GET -> what this server can do: Search Console sign-in, whether it is connected, which AI engines have keys.
export function GET(req: Request): Response {
  let connected = false;
  try { connected = configured() && !!readSession(req); } catch { /* no session secret */ }
  return json(200, { demo: false, gscConfigured: configured(), gscConnected: connected, aiEngines: configuredEngines() });
}
