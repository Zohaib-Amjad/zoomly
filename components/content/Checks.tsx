'use client';
// A list of pass / to-do checks with the fix shown under each open one (used by Content and Local).
import { cx } from '../ui';

export type Check = { id: string; ok: boolean; label: string; fix: string };

export function CheckList({ checks, className }: { checks: Check[]; className?: string }) {
  return (
    <ul className={cx('m-0 list-none overflow-hidden rounded-2xl border border-line p-0', className)}>
      {checks.map((c, i) => (
        <li key={c.id} className={cx(i > 0 && 'border-t border-line')}>
          <details open={!c.ok} className="group">
            <summary className="grid min-h-11 cursor-pointer list-none grid-cols-[14px_minmax(0,1fr)_auto] items-center gap-3 px-[18px] py-3.5 group-open:bg-soft [&::-webkit-details-marker]:hidden">
              <span aria-hidden="true" className={cx('size-3 rounded-full', c.ok ? 'bg-brand' : 'bg-warn')} />
              <span>{c.label}</span>
              <span className={cx('font-head text-sm font-bold', c.ok ? 'text-brand' : 'text-err')}>{c.ok ? 'Done' : 'To do'}</span>
            </summary>
            {!c.ok && <div className="py-1 pr-[18px] pl-11 text-[15px] text-muted">{c.fix}</div>}
          </details>
        </li>
      ))}
    </ul>
  );
}

/** Tone for a 0-100 score: green from `good`, amber from `fair`, red below. */
export const scoreTone = (score: number, good = 80, fair = 60): 'ok' | 'warn' | 'err' => (score >= good ? 'ok' : score >= fair ? 'warn' : 'err');
