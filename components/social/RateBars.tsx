'use client';
// Engagement rate per day of the week or per 3-hour slot, best one in bold.
import { pct } from '../../core/format';
import type { TimeGroup } from '../../core/social';
import { Bar, cx } from '../ui';

export default function RateBars({ groups, best, label }: { groups: TimeGroup[]; best: TimeGroup | null; label: string }) {
  const max = Math.max(...groups.map((x) => x.rate), 0.0001);
  return (
    <table aria-label={label}>
      <thead className="sr-only"><tr><th scope="col">When</th><th scope="col">Share of the best</th><th scope="col">Engagement rate</th><th scope="col">Posts</th></tr></thead>
      <tbody>
        {groups.map((x) => (
          <tr key={x.key} className={cx(best && x.key === best.key && '[&>td]:font-semibold')}>
            <td className="whitespace-nowrap">{x.label}</td>
            <td className="w-full"><Bar value={x.rate / max} className="mt-0!" /></td>
            <td className="num">{pct(x.rate)}</td>
            <td className="num text-muted">{x.posts}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
