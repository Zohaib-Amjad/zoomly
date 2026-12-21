export const runtime = 'nodejs';
export const maxDuration = 10;
export const dynamic = 'force-dynamic';

// Health check for hosts like Railway: answers 200 when the app is up.
export function GET(): Response {
  return new Response(JSON.stringify({ ok: true }), { status: 200, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
}
