// Small formatting helpers shared by every screen (pure, no DOM).

export const fmt = (n: number | null | undefined): string => (n ?? 0).toLocaleString('en-US');
export const pct = (n: number | null | undefined): string => ((n || 0) * 100).toFixed(1) + '%';
export const when = (iso: string): string =>
  new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
export const host = (u: string): string => {
  try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u; }
};
export const csvCell = (v: unknown): string => `"${String(v ?? '').replace(/"/g, '""')}"`;
export const toCsv = (head: string[], rows: unknown[][]): string => [head.join(','), ...rows.map((r) => r.map(csvCell).join(','))].join('\n');
/** Only http(s) links may become an href. */
export const safeUrl = (u: unknown): string => (typeof u === 'string' && /^https?:\/\//i.test(u) ? u : '');
