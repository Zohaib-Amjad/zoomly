'use client';
// Zoomly's building blocks, styled with Tailwind. Screens use these so every toolkit looks the same.
import { useEffect, useId, useRef, useState, type ComponentProps, type ReactNode } from 'react';

const cx = (...c: Array<string | false | null | undefined>) => c.filter(Boolean).join(' ');
export { cx };

export function PageHead({ title, lede, children }: { title: string; lede?: ReactNode; children?: ReactNode }) {
  return (
    <header className="mb-5">
      <h1>{title}</h1>
      {lede && <p className="m-0 max-w-[68ch] text-muted">{lede}</p>}
      {children}
    </header>
  );
}

export function Section({ title, aside, children, className }: { title?: ReactNode; aside?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cx('mt-8', className)}>
      {(title || aside) && (
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2.5">
          {title && <h2 className="m-0">{title}</h2>}
          {aside}
        </div>
      )}
      {children}
    </section>
  );
}

export function Card({ soft, className, children, ...rest }: ComponentProps<'div'> & { soft?: boolean }) {
  return <div className={cx('rounded-2xl border px-5 py-[18px]', soft ? 'border-transparent bg-soft' : 'border-line bg-white', className)} {...rest}>{children}</div>;
}

export function Grid({ cols = 2, className, children }: { cols?: 2 | 3 | 4; className?: string; children: ReactNode }) {
  const c = { 2: 'sm:grid-cols-2', 3: 'sm:grid-cols-2 lg:grid-cols-3', 4: 'grid-cols-2 lg:grid-cols-4' }[cols];
  return <div className={cx('grid gap-4', c, className)}>{children}</div>;
}

type Tone = 'ok' | 'err' | 'warn' | 'note' | 'ink';
const toneText: Record<Tone, string> = { ok: 'text-brand', err: 'text-err', warn: 'text-warn', note: 'text-note', ink: 'text-ink' };

export function Stat({ value, label, tone = 'ink', sub }: { value: ReactNode; label: ReactNode; tone?: Tone; sub?: ReactNode }) {
  return (
    <Card>
      <div className={cx('font-head text-[clamp(24px,3vw,34px)] leading-[1.1] font-bold', toneText[tone])}>{value}</div>
      <div className="text-sm text-muted">{label}</div>
      {sub && <div className="mt-1 text-sm text-muted">{sub}</div>}
    </Card>
  );
}

export function Notice({ tone = 'ok', children, className }: { tone?: 'ok' | 'warn' | 'err'; children: ReactNode; className?: string }) {
  const bg = { ok: 'bg-brand-soft', warn: 'bg-warn-soft', err: 'bg-err-soft' }[tone];
  return <div role={tone === 'err' ? 'alert' : undefined} className={cx('mb-4 rounded-xl px-4 py-3 text-[15px]', bg, className)}>{children}</div>;
}

type BtnKind = 'primary' | 'ghost' | 'light';
const btnBase = 'inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-xl px-5 py-2.5 font-semibold no-underline transition-colors disabled:cursor-wait disabled:opacity-55';
const btnKind: Record<BtnKind, string> = {
  primary: 'border-0 bg-brand text-white hover:bg-brand-2',
  ghost: 'border-[1.5px] border-brand bg-white text-brand hover:bg-brand-soft',
  light: 'border-0 bg-white text-brand hover:bg-brand-soft',
};
export const buttonClass = (kind: BtnKind = 'primary', small = false) => cx(btnBase, btnKind[kind], small && 'min-h-[38px] whitespace-nowrap px-3 py-1.5 text-sm');

export function Button({ kind = 'primary', small, className, type = 'button', ...rest }: ComponentProps<'button'> & { kind?: BtnKind; small?: boolean }) {
  return <button type={type} className={cx(buttonClass(kind, small), className)} {...rest} />;
}

export function LinkButton({ kind = 'primary', small, className, ...rest }: ComponentProps<'a'> & { kind?: BtnKind; small?: boolean }) {
  return <a className={cx(buttonClass(kind, small), className)} {...rest} />;
}

export function Row({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cx('flex flex-wrap items-center gap-2.5', className)}>{children}</div>;
}

const fieldClass = 'w-full min-h-12 rounded-xl border-[1.5px] border-line bg-white px-3.5 py-2.5';

/** A labelled input, select or textarea. `hint` shows small grey text after the label. */
export function Field({ label, hint, children, className }: { label: ReactNode; hint?: ReactNode; children: (id: string) => ReactNode; className?: string }) {
  const id = useId();
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold">{label}{hint && <span className="font-normal text-muted"> {hint}</span>}</label>
      {children(id)}
    </div>
  );
}

export function Input({ className, ...rest }: ComponentProps<'input'>) {
  return <input className={cx(fieldClass, className)} {...rest} />;
}
export function Select({ className, ...rest }: ComponentProps<'select'>) {
  return <select className={cx(fieldClass, 'px-3', className)} {...rest} />;
}
export function TextArea({ className, mono, ...rest }: ComponentProps<'textarea'> & { mono?: boolean }) {
  return <textarea className={cx(fieldClass, 'min-h-[130px]', mono ? 'font-mono text-sm leading-snug' : 'text-[15px] leading-normal', className)} {...rest} />;
}

export function Chip({ bad, children, className }: { bad?: boolean; children: ReactNode; className?: string }) {
  return <span className={cx('inline-block rounded-full px-3 py-1 text-sm font-semibold whitespace-nowrap', bad ? 'bg-err-soft text-err' : 'bg-brand-soft text-brand', className)}>{children}</span>;
}

export function Tag({ live, children }: { live?: boolean; children: ReactNode }) {
  return <span className={cx('rounded-full px-2 py-0.5 text-xs font-semibold whitespace-nowrap', live ? 'bg-brand-soft text-brand' : 'bg-soft text-muted')}>{children}</span>;
}

/** Horizontal bar for a share between 0 and 1. */
export function Bar({ value, className }: { value: number; className?: string }) {
  return <span className={cx('mt-1.5 block h-2.5 min-w-20 overflow-hidden rounded-full bg-soft', className)}><i className="block h-full rounded-full bg-brand" style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%` }} /></span>;
}

export function Progress({ value, label }: { value: number; label?: string }) {
  return (
    <div role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(value * 100)} aria-label={label} className="my-1.5 h-2.5 overflow-hidden rounded-full bg-soft">
      <i className="block h-full bg-brand transition-[width] duration-300" style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%` }} />
    </div>
  );
}

/** Wraps a table so wide tables scroll sideways on phones. */
export function TableWrap({ card = true, children }: { card?: boolean; children: ReactNode }) {
  return <div className={cx('overflow-x-auto', card && 'rounded-2xl border border-line bg-white px-5 py-3')}>{children}</div>;
}

export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: Array<[T, string]>; value: T; onChange: (v: T) => void }) {
  return (
    <div role="tablist" className="mb-3 flex flex-wrap gap-1.5">
      {tabs.map(([k, l]) => (
        <button key={k} role="tab" type="button" aria-selected={value === k} onClick={() => onChange(k)}
          className={cx('min-h-10 cursor-pointer rounded-full border-[1.5px] px-3.5 py-1.5 font-medium', value === k ? 'border-brand bg-brand text-white' : 'border-line bg-white')}>{l}</button>
      ))}
    </div>
  );
}

/** A pill-shaped checkbox or radio with its label. */
export function Pick({ label, note, disabled, className, ...input }: ComponentProps<'input'> & { label: ReactNode; note?: ReactNode }) {
  return (
    <label className={cx('inline-flex min-h-11 items-center gap-2 rounded-full border-[1.5px] border-line px-3.5 py-1.5 font-medium has-[:checked]:border-brand has-[:checked]:bg-brand-soft', disabled ? 'cursor-not-allowed text-muted' : 'cursor-pointer', className)}>
      <input disabled={disabled} {...input} />{label}{note && <small className="text-xs text-muted">{note}</small>}
    </label>
  );
}

/** A file picker that also takes dropped files. */
export function FileDrop({ accept, multiple, onFiles, title = 'Choose or drop the file', hint }: { accept?: string; multiple?: boolean; onFiles: (f: File[]) => void; title?: string; hint?: ReactNode }) {
  const [over, setOver] = useState(false);
  const ref = useRef<HTMLInputElement>(null);
  return (
    <label className={cx('block cursor-pointer rounded-2xl border-2 border-dashed bg-soft p-5 text-center', over ? 'border-brand' : 'border-line')}
      onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); if (e.dataTransfer.files.length) onFiles([...e.dataTransfer.files]); }}>
      <input ref={ref} type="file" hidden accept={accept} multiple={multiple} onChange={(e) => { const f = [...(e.target.files || [])]; if (f.length) onFiles(f); if (ref.current) ref.current.value = ''; }} />
      <b>{title}</b>{hint && <div className="text-sm text-muted">{hint}</div>}
    </label>
  );
}

/** Health score ring, 0 to 100. Null shows an empty ring. */
export function Gauge({ score, size = 150, onDark = false }: { score: number | null | undefined; size?: number; onDark?: boolean }) {
  const empty = score === null || score === undefined;
  const r = 58, c = 2 * Math.PI * r, v = empty ? 0 : Math.max(0, Math.min(100, score));
  const col = onDark ? '#fff' : v >= 80 ? 'var(--color-brand)' : v >= 60 ? 'var(--color-warn)' : 'var(--color-err)';
  return (
    <svg width={size} height={size} viewBox="0 0 140 140" role="img" aria-label={empty ? 'No audit yet' : `Site health ${v} out of 100`}>
      <circle cx="70" cy="70" r={r} fill="none" stroke={onDark ? 'rgba(255,255,255,.22)' : 'var(--color-line)'} strokeWidth="14" />
      <circle cx="70" cy="70" r={r} fill="none" stroke={col} strokeWidth="14" strokeLinecap="round" strokeDasharray={`${(c * v) / 100} ${c}`} transform="rotate(-90 70 70)" opacity={empty ? 0 : 1} />
      <text x="70" y="72" textAnchor="middle" dominantBaseline="middle" fontFamily="Unbounded" fontWeight="700" fontSize="34" fill={onDark ? '#fff' : 'var(--color-ink)'}>{empty ? '\u2013' : v}</text>
      <text x="70" y="100" textAnchor="middle" fontSize="12" fill={onDark ? 'var(--color-on-brand)' : 'var(--color-muted)'}>health</text>
    </svg>
  );
}

/** Green feature band used at the top of Overview and reports. */
export function Band({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <section className="mb-5 grid items-center gap-6 rounded-[20px] bg-brand p-[clamp(20px,3vw,36px)] text-white md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] [&_h1]:text-white [&_h2]:text-white [&_p]:text-on-brand">
      <div>{children}</div>
      {aside && <div className="justify-self-center">{aside}</div>}
    </section>
  );
}

export type Series = { key: string; label: string; color: string; width?: number };
/** Line chart sized to its container. rows: [{key: label on the x axis, ...values}] */
export function LineChart<R extends { key: string }>({ rows, series, height = 220, label }: { rows: R[]; series: Series[]; height?: number; label: string }) {
  const ref = useRef<SVGSVGElement>(null);
  const [w, setW] = useState(600);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth || 600));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  if (!rows.length) return null;
  const P = { l: 8, r: 8, t: 14, b: 26 }, H = height;
  const xs = (i: number) => P.l + (i / Math.max(rows.length - 1, 1)) * (w - P.l - P.r);
  const path = (k: string) => {
    const vals = rows.map((r) => Number((r as Record<string, unknown>)[k]) || 0), max = Math.max(...vals, 1);
    return vals.map((v, i) => `${i ? 'L' : 'M'}${xs(i).toFixed(1)},${(P.t + (1 - v / max) * (H - P.t - P.b)).toFixed(1)}`).join('');
  };
  const ticks = [...new Set([0, Math.floor((rows.length - 1) / 2), rows.length - 1])];
  return (
    <>
      <svg ref={ref} className="block w-full" style={{ height: H }} viewBox={`0 0 ${w} ${H}`} role="img" aria-label={label}>
        {series.map((s) => <path key={s.key} d={path(s.key)} fill="none" stroke={s.color} strokeWidth={s.width ?? 2} />)}
        {ticks.map((i) => <text key={i} x={xs(i)} y={H - 6} fontSize="12" fill="var(--color-muted)" textAnchor={i === 0 ? 'start' : i === rows.length - 1 ? 'end' : 'middle'}>{rows[i].key}</text>)}
      </svg>
      <div className="flex gap-4 text-sm text-muted">
        {series.map((s) => <span key={s.key}><b className="mr-1.5 inline-block h-1 w-3.5 rounded-sm align-middle" style={{ background: s.color }} />{s.label}</span>)}
      </div>
    </>
  );
}

/** Copy text to the clipboard from a click; shows "Copied" or a fallback message. */
export function CopyButton({ text, label = 'Copy', kind = 'ghost', small = true }: { text: string | (() => string); label?: string; kind?: BtnKind; small?: boolean }) {
  const [done, setDone] = useState('');
  return (
    <Button kind={kind} small={small} onClick={async () => {
      try { await navigator.clipboard.writeText(typeof text === 'function' ? text() : text); setDone('Copied'); } catch { setDone('Copy blocked here'); }
      setTimeout(() => setDone(''), 2000);
    }}>{done || label}</Button>
  );
}

export const Muted = ({ small, children, className }: { small?: boolean; children: ReactNode; className?: string }) => <p className={cx('text-muted', small && 'text-sm', className)}>{children}</p>;
