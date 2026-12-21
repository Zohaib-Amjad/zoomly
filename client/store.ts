'use client';
// Browser storage for Zoomly. Keys keep the `zoomly:` prefix used since v0.1, so saved data carries over.
import { useCallback, useSyncExternalStore } from 'react';

const PREFIX = 'zoomly:';
const listeners = new Map<string, Set<() => void>>();
const cache = new Map<string, { raw: string | null; value: unknown }>();

function rawOf(key: string): string | null {
  try { return localStorage.getItem(PREFIX + key); } catch { return null; }
}

export function readStore<T>(key: string, fallback: T): T {
  const raw = rawOf(key);
  const hit = cache.get(key);
  if (hit && hit.raw === raw) return (raw === null ? fallback : hit.value) as T;
  let value: unknown = fallback;
  if (raw !== null) { try { value = JSON.parse(raw); } catch { value = fallback; } }
  cache.set(key, { raw, value });
  return value as T;
}

export function writeStore<T>(key: string, value: T): void {
  try { localStorage.setItem(PREFIX + key, JSON.stringify(value)); } catch { /* storage full or blocked */ }
  listeners.get(key)?.forEach((fn) => fn());
}

function subscribe(key: string, fn: () => void): () => void {
  let set = listeners.get(key);
  if (!set) listeners.set(key, (set = new Set()));
  set.add(fn);
  const onStorage = (e: StorageEvent) => { if (e.key === PREFIX + key) fn(); };
  window.addEventListener('storage', onStorage);
  return () => { set.delete(fn); window.removeEventListener('storage', onStorage); };
}

/** React state kept in localStorage and shared by every component that uses the same key. */
export function useStored<T>(key: string, fallback: T): [T, (next: T | ((prev: T) => T)) => void] {
  const value = useSyncExternalStore(
    useCallback((fn: () => void) => subscribe(key, fn), [key]),
    () => readStore(key, fallback),
    () => fallback,
  );
  const set = useCallback((next: T | ((prev: T) => T)) => {
    const prev = readStore(key, fallback);
    writeStore(key, typeof next === 'function' ? (next as (p: T) => T)(prev) : next);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return [value, set];
}

/** Starts a file download; in the preview frame downloads are blocked, so callers fall back to copying. */
export function download(name: string, text: string, type = 'text/csv'): boolean {
  try {
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([text], { type })), download: name });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    return true;
  } catch { return false; }
}
