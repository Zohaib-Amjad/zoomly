'use client';
// A list of pass/warn checks with a coloured dot, used by the caption and ad text checkers.
import { cx } from '../ui';

export type CheckItem = { id: string; ok: boolean; label: string; detail: string };

export default function CheckList({ checks, className }: { checks: CheckItem[]; className?: string }) {
  return (
    <ul className={cx('m-0 list-none overflow-hidden rounded-2xl border border-line p-0', className)}>
      {checks.map((c) => (
        <li key={c.id} className="grid min-h-11 grid-cols-[14px_minmax(0,1fr)_auto] items-center gap-3 border-line px-[18px] py-3.5 [&+li]:border-t">
          <span className={cx('size-3 rounded-full', c.ok ? 'bg-brand' : 'bg-warn')} aria-hidden="true" />
          <span>{c.label}<span className="sr-only">{c.ok ? ' (passes)' : ' (needs work)'}</span></span>
          <span className="font-head text-[13px] font-bold">{c.detail}</span>
        </li>
      ))}
    </ul>
  );
}
