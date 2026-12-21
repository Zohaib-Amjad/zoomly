// Helpers for Zoomly's route handlers (Web Request/Response, Node runtime).
import crypto from 'node:crypto';

/** JSON response that is never cached. */
export function json(status: number, data: unknown, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers },
  });
}

/** Reads a JSON body up to 1 MB. Throws on bad JSON or a body that is too large. */
export async function readJson<T = Record<string, unknown>>(req: Request): Promise<T> {
  const raw = await req.text();
  if (raw.length > 1e6) throw new Error('Body too large');
  const value: unknown = raw ? JSON.parse(raw) : {};
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Body must be an object');
  return value as T;
}

export function query(req: Request): Record<string, string> {
  return Object.fromEntries(new URL(req.url).searchParams);
}

export function cookies(req: Request): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of (req.headers.get('cookie') || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) {
      try { out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim()); } catch { /* skip a malformed cookie */ }
    }
  }
  return out;
}

/** Public origin of the app, from APP_URL or the proxy headers Railway sets. */
export function baseUrl(req: Request): string {
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/$/, '');
  const u = new URL(req.url);
  const proto = req.headers.get('x-forwarded-proto')?.split(',')[0].trim() || u.protocol.replace(':', '');
  const host = req.headers.get('x-forwarded-host')?.split(',')[0].trim() || req.headers.get('host') || u.host;
  return `${proto}://${host}`;
}

export function clientIp(req: Request): string {
  return (req.headers.get('x-forwarded-for') || req.headers.get('x-real-ip') || 'local').split(',')[0].trim();
}

const buckets = new Map<string, number[]>();
/**
 * Per-IP hourly limit kept in memory (one Railway instance). Returns a 429 Response when the
 * caller is over the limit, otherwise records the call and returns null.
 * `envName` lets the owner change the limit, e.g. ZOOMLY_PR_HOURLY_LIMIT.
 */
export function rateLimit(req: Request, name: string, fallback: number, envName?: string): Response | null {
  const limit = Number(envName && process.env[envName]) || fallback;
  const key = name + '|' + clientIp(req);
  const now = Date.now();
  const list = (buckets.get(key) || []).filter((t) => now - t < 3600e3);
  if (list.length >= limit) return json(429, { error: 'Too many checks this hour. Try again later.' });
  list.push(now);
  buckets.set(key, list);
  return null;
}

// AES-256-GCM sealed cookie values, keyed from SESSION_SECRET.
function key(): Buffer {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 16) throw new Error('SESSION_SECRET is not set (needs 16+ characters)');
  return crypto.createHash('sha256').update(s).digest();
}
export function seal(obj: unknown): string {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', key(), iv);
  const enc = Buffer.concat([c.update(JSON.stringify(obj), 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), enc]).toString('base64url');
}
export function unseal<T = unknown>(str: string | undefined): T | null {
  if (!str) return null;
  try {
    const b = Buffer.from(str, 'base64url');
    const d = crypto.createDecipheriv('aes-256-gcm', key(), b.subarray(0, 12));
    d.setAuthTag(b.subarray(12, 28));
    return JSON.parse(Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8')) as T;
  } catch { return null; }
}

/** Set-Cookie value. `httpOnly:false` for the short message cookie the page reads. */
export function cookie(name: string, value: string, req: Request, maxAge: number, httpOnly = true): string {
  const secure = baseUrl(req).startsWith('https') ? '; Secure' : '';
  return `${name}=${encodeURIComponent(value)}; Path=/${httpOnly ? '; HttpOnly' : ''}; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}

/** Cleans a short text field from a request body. */
export const clean = (s: unknown, max = 60): string => String(s ?? '').replace(/[\u0000-\u001f"]/g, ' ').trim().slice(0, max);
