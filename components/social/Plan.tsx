'use client';
// Posting plan kept on this device (localStorage key zoomly:socialPlan).
import { useState } from 'react';
import { download } from '../../client/store';
import { planCsv, type PlanItem } from '../../core/social';
import { Button, Muted, Row, Select, TableWrap, cx } from '../ui';

export const STATUSES = ['Idea', 'Ready', 'Posted'];

export default function Plan({ plan, onChange }: { plan: PlanItem[]; onChange: (p: PlanItem[]) => void }) {
  const [blocked, setBlocked] = useState(false);
  if (!plan.length) return <Muted small>Nothing planned yet.</Muted>;
  const today = new Date().toISOString().slice(0, 10);
  const rows = [...plan].sort((a, b) => a.date.localeCompare(b.date));
  const late = (p: PlanItem) => p.date < today && p.status !== 'Posted';
  return (
    <>
      <TableWrap>
        <table>
          <thead><tr><th scope="col" className="num">Date</th><th scope="col">Network</th><th scope="col">Post</th><th scope="col">Status</th><th scope="col"><span className="sr-only">Remove</span></th></tr></thead>
          <tbody>
            {rows.map((p) => (
              <tr key={p.id} className={cx(late(p) && '[&>td]:bg-warn-soft')}>
                <td className="num whitespace-nowrap">{p.date}{late(p) && <span className="sr-only"> (past its date, not posted)</span>}</td>
                <td>{p.platform}</td>
                <td className="max-w-[420px] whitespace-pre-wrap [overflow-wrap:anywhere]">{p.text.slice(0, 280)}</td>
                <td>
                  <Select aria-label="Status" className="min-h-10 w-auto py-1.5" value={p.status}
                    onChange={(e) => onChange(plan.map((x) => (x.id === p.id ? { ...x, status: e.target.value } : x)))}>
                    {STATUSES.map((s) => <option key={s}>{s}</option>)}
                  </Select>
                </td>
                <td><Button kind="ghost" small onClick={() => onChange(plan.filter((x) => x.id !== p.id))}>Remove</Button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </TableWrap>
      <Row className="mt-2.5">
        <Button kind="ghost" small onClick={() => setBlocked(!download('zoomly-posting-plan.csv', planCsv(plan)))}>{blocked ? 'Download blocked' : 'Download plan as CSV'}</Button>
        <span className="text-sm text-muted">{rows.some(late) ? 'Rows past their date and not posted are marked.' : ''}</span>
      </Row>
    </>
  );
}
