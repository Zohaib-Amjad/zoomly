'use client';
import { createContext, useContext } from 'react';

/** Claude on the preview page (artifact runtime `claude.use('sample')`). Null in the deployed app. */
export type PreviewAnswer = { text?: string; sources?: Array<string | { url?: string }> } | null;
export type Sampler = ((prompt: string, opts?: { webSearch?: boolean; cache?: boolean }) => Promise<PreviewAnswer>) & {
  limits?: () => Promise<{ webSearch?: boolean } | null>;
};

export type ServerInfo = { gscConfigured: boolean; gscConnected: boolean; aiEngines: string[] };

export type Zoomly = {
  /** True in the no-server preview build. */
  demo: boolean;
  server: ServerInfo;
  preview: Sampler | null;
  setServer: (s: Partial<ServerInfo>) => void;
};

export const DEMO = process.env.NEXT_PUBLIC_ZOOMLY_DEMO === '1';

export const ZoomlyContext = createContext<Zoomly>({
  demo: DEMO,
  server: { gscConfigured: false, gscConnected: false, aiEngines: [] },
  preview: null,
  setServer: () => {},
});

export const useZoomly = () => useContext(ZoomlyContext);

/** Calls one of Zoomly's API routes. Relative path, so it works under any base path. */
export async function api<T>(name: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  const { json, ...rest } = init || {};
  const res = await fetch('api/' + name, json === undefined ? rest : { method: 'POST', ...rest, headers: { 'content-type': 'application/json', ...rest.headers }, body: JSON.stringify(json) });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw Object.assign(new Error(data.error || `The server answered ${res.status}`), { status: res.status, data });
  return data;
}
