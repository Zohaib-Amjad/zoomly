'use client';
// The expandable list of audit issues, used by Site Audit, the page checker and Overview.
import type { IssueGroup, Severity } from '../../core/analyze';
import { fmt } from '../../core/format';
import { Notice, cx } from '../ui';

const dotTone: Record<Severity, string> = { error: 'bg-err', warning: 'bg-warn', notice: 'bg-note' };

export function SevDot({ sev }: { sev: Severity }) {
  return <span className={cx('size-3 rounded-full', dotTone[sev])} title={sev} aria-label={sev} role="img" />;
}

/**
 * Issues grouped by check. `showPages` lists the affected pages (up to 50) under each fix;
 * Overview shows only the fix. `empty` replaces the default "no issues" notice.
 */
export function IssueList({ issues, showPages = true, empty }: { issues: IssueGroup[]; showPages?: boolean; empty?: React.ReactNode }) {
  if (!issues.length) return <>{empty ?? <Notice>No issues found on these pages.</Notice>}</>;
  return (
    <ul className="m-0 list-none overflow-hidden rounded-2xl border border-line p-0 [&>li+li]:border-t [&>li+li]:border-line">
      {issues.map((i) => (
        <li key={i.id}>
          <details className="group">
            <summary className="grid min-h-11 cursor-pointer list-none grid-cols-[14px_minmax(0,1fr)_auto] items-center gap-3 px-[18px] py-3.5 group-open:bg-soft [&::-webkit-details-marker]:hidden">
              <SevDot sev={i.sev} /><span>{i.label}</span><span className="font-head text-[15px] font-bold">{fmt(i.pages.length)}</span>
            </summary>
            <div className="py-1 pr-[18px] pl-11 text-[15px] text-muted">{i.fix}</div>
            {showPages && (
              <ul className="mt-1.5 mb-3.5 list-none py-0 pr-[18px] pl-11 text-sm">
                {i.pages.slice(0, 50).map((p, n) => (
                  <li key={n} className="py-1 [overflow-wrap:anywhere]">{p.url} {p.detail && <span className="text-muted">· {p.detail}</span>}</li>
                ))}
                {i.pages.length > 50 && <li className="py-1"><span className="text-muted">and {i.pages.length - 50} more</span></li>}
              </ul>
            )}
          </details>
        </li>
      ))}
    </ul>
  );
}
