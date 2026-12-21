// Google Search Console over plain fetch (no googleapis dependency).
import crypto from 'node:crypto';
import { seal, unseal, cookies, cookie, baseUrl } from './http.ts';

const SCOPE = 'https://www.googleapis.com/auth/webmasters.readonly';
const COOKIE = 'zoomly_gsc';

/** Sealed in the zoomly_gsc cookie: refresh token, access token and its expiry (ms). */
export type GscSession = { rt?: string; at?: string; exp?: number };
export type GscRow = { key: string; clicks: number; impressions: number; ctr: number; position: number };
export type GscSite = { url: string; permission: string };
export type GscData = {
  site: string; range: { startDate: string; endDate: string }; source: 'live' | 'import';
  dates: GscRow[]; queries: GscRow[]; pages: GscRow[]; countries: GscRow[]; devices: GscRow[];
};
/** Error with the HTTP status Google answered (401 means sign in again). */
export type GscError = Error & { code?: number };

export const configured = (): boolean => !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET && process.env.SESSION_SECRET);
const redirectUri = (req: Request) => `${baseUrl(req)}/api/gsc-callback`;

export function authUrl(req: Request): { url: string; state: string } {
  const state = crypto.randomBytes(16).toString('hex');
  const u = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  u.search = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID || '', redirect_uri: redirectUri(req), response_type: 'code',
    scope: SCOPE, access_type: 'offline', prompt: 'consent', include_granted_scopes: 'true', state,
  }).toString();
  return { url: u.toString(), state };
}

type Token = { access_token: string; refresh_token?: string; expires_in: number; error?: string; error_description?: string };

async function tokenRequest(params: Record<string, string>): Promise<Token> {
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: process.env.GOOGLE_CLIENT_ID || '', client_secret: process.env.GOOGLE_CLIENT_SECRET || '', ...params }),
  });
  const data = (await res.json()) as Token;
  if (!res.ok) throw new Error(data.error_description || data.error || 'Google sign-in failed');
  return data;
}

export async function exchangeCode(req: Request, code: string): Promise<GscSession> {
  const t = await tokenRequest({ code, grant_type: 'authorization_code', redirect_uri: redirectUri(req) });
  return { rt: t.refresh_token, at: t.access_token, exp: Date.now() + (t.expires_in - 60) * 1000 };
}

export function readSession(req: Request): GscSession | null {
  const v = cookies(req)[COOKIE];
  return v ? unseal<GscSession>(v) : null;
}
export const sessionCookie = (req: Request, s: GscSession): string => cookie(COOKIE, seal(s), req, 60 * 60 * 24 * 60);
export const clearCookie = (req: Request): string => cookie(COOKIE, '', req, 0);

const fail = (message: string, code: number): GscError => Object.assign(new Error(message), { code });

// Returns [accessToken, updatedSession|null]
async function access(s: GscSession): Promise<[string, GscSession | null]> {
  if (s.at && (s.exp || 0) > Date.now()) return [s.at, null];
  if (!s.rt) throw fail('Please connect Search Console again', 401);
  const t = await tokenRequest({ refresh_token: s.rt, grant_type: 'refresh_token' });
  const ns = { ...s, at: t.access_token, exp: Date.now() + (t.expires_in - 60) * 1000 };
  return [ns.at, ns];
}

async function google<T>(s: GscSession, path: string, body?: unknown): Promise<[T, GscSession | null]> {
  const [at, ns] = await access(s);
  const res = await fetch('https://www.googleapis.com/webmasters/v3' + path, {
    method: body ? 'POST' : 'GET',
    headers: { authorization: `Bearer ${at}`, ...(body ? { 'content-type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: { message?: string } };
  if (!res.ok) throw fail(data.error?.message || `Search Console error ${res.status}`, res.status);
  return [data, ns];
}

export async function listSites(s: GscSession): Promise<[GscSite[], GscSession | null]> {
  const [d, ns] = await google<{ siteEntry?: Array<{ siteUrl: string; permissionLevel: string }> }>(s, '/sites');
  return [(d.siteEntry || []).filter((e) => e.permissionLevel !== 'siteUnverifiedUser').map((e) => ({ url: e.siteUrl, permission: e.permissionLevel })), ns];
}

const iso = (d: Date) => d.toISOString().slice(0, 10);
type ApiRow = { keys: string[]; clicks: number; impressions: number; ctr: number; position: number };

// One call per dimension set; Search Console data lags ~2 days.
export async function report(s: GscSession, site: string, days = 28): Promise<[GscData, GscSession | null]> {
  const end = new Date(Date.now() - 2 * 864e5);
  const start = new Date(end.getTime() - (days - 1) * 864e5);
  const base = { startDate: iso(start), endDate: iso(end) };
  const q = (dimensions: string[], rowLimit: number) => google<{ rows?: ApiRow[] }>(s, `/sites/${encodeURIComponent(site)}/searchAnalytics/query`, { ...base, dimensions, rowLimit });
  let session: GscSession | null = null;
  const run = async (dims: string[], n: number) => { const [d, ns] = await q(dims, n); if (ns) { session = ns; s = ns; } return d.rows || []; };
  const dates = await run(['date'], 500);
  const [queries, pages, countries, devices] = await Promise.all([run(['query'], 250), run(['page'], 250), run(['country'], 50), run(['device'], 5)]);
  const row = (r: ApiRow): GscRow => ({ key: r.keys[0], clicks: r.clicks, impressions: r.impressions, ctr: r.ctr, position: r.position });
  return [{ site, range: base, source: 'live', dates: dates.map(row), queries: queries.map(row), pages: pages.map(row), countries: countries.map(row), devices: devices.map(row) }, session];
}
