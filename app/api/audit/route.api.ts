import { auditSite } from '../../../server/crawl.ts';
import { json, rateLimit, readJson } from '../../../server/http.ts';

export const runtime = 'nodejs';
export const maxDuration = 300;
export const dynamic = 'force-dynamic';

// POST {url, maxPages} -> NDJSON stream: {type:'progress',...} lines, then {type:'result', report} or {type:'error'}
export async function POST(req: Request): Promise<Response> {
  let body: { url?: unknown; maxPages?: unknown };
  try { body = await readJson(req); } catch { return json(400, { error: 'Bad request' }); }
  const limited = rateLimit(req, 'audit', 30, 'ZOOMLY_AUDIT_HOURLY_LIMIT');
  if (limited) return limited;
  const enc = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(ctrl) {
      let open = true;
      const line = (o: unknown) => { if (open) { try { ctrl.enqueue(enc.encode(JSON.stringify(o) + '\n')); } catch { open = false; } } };
      try {
        const report = await auditSite(body.url, { maxPages: Number(body.maxPages) || undefined, onProgress: (p) => line({ type: 'progress', ...p }) });
        line({ type: 'result', report });
      } catch (e) {
        line({ type: 'error', error: (e as Error).message || 'Audit failed' });
      }
      if (open) ctrl.close();
    },
  });
  return new Response(stream, {
    status: 200,
    headers: { 'content-type': 'application/x-ndjson; charset=utf-8', 'cache-control': 'no-store', 'x-accel-buffering': 'no' },
  });
}
