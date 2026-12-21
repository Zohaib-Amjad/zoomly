'use client';
import { useState } from 'react';
import { parseReviews, replyDraft, reviewSummary, type Review } from '../../core/local';
import { Bar, Card, Chip, CopyButton, Field, Grid, Stat, TextArea } from '../ui';

function ReplyBox({ review, bizName }: { review: Review; bizName: string }) {
  const [text, setText] = useState(() => replyDraft(review, bizName));
  return (
    <>
      <Field className="mt-2" label="Reply">{(id) => <TextArea id={id} className="min-h-20" value={text} onChange={(e) => setText(e.target.value)} />}</Field>
      <div className="mt-1.5"><CopyButton text={() => text} label="Copy reply" /></div>
    </>
  );
}

/** Summary of pasted reviews. Renders nothing when no review could be read. */
export function ReviewsResult({ text, bizName }: { text: string; bizName: string }) {
  const list = parseReviews(text);
  if (!list.length) return null;
  const s = reviewSummary(list);
  const worst = list.filter((r) => !r.replied).sort((a, c) => (a.rating || 9) - (c.rating || 9)).slice(0, 5);
  return (
    <>
      <Grid cols={4} className="mt-4">
        <Stat value={s.avg ? s.avg.toFixed(1) : '\u2013'} label="Average stars" sub={`from ${s.rated} rated review${s.rated === 1 ? '' : 's'}`} />
        <Stat value={s.count} label="Reviews pasted" />
        <Stat value={s.unanswered} tone={s.unanswered ? 'warn' : 'ok'} label="Without a reply" />
        <Card>
          <table aria-label="Reviews by star rating">
            <tbody>
              {s.dist.map((d) => (
                <tr key={d.stars}>
                  <th scope="row" className="border-0 px-1.5 py-0.5 whitespace-nowrap text-ink">{d.stars} {'\u2605'}</th>
                  <td className="w-full border-0 px-1.5 py-0.5 align-middle"><Bar value={s.rated ? d.n / s.rated : 0} className="m-0" /></td>
                  <td className="num border-0 px-1.5 py-0.5">{d.n}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </Grid>
      <Grid className="mt-4">
        <Card>
          <h3>What people praise</h3>
          <div className="flex flex-wrap gap-2">{s.praise.length ? s.praise.map((w) => <Chip key={w.word}>{w.word} · {w.n}</Chip>) : <span className="text-sm text-muted">Not enough reviews yet</span>}</div>
        </Card>
        <Card>
          <h3>What people complain about</h3>
          <div className="flex flex-wrap gap-2">{s.complaints.length ? s.complaints.map((w) => <Chip key={w.word} bad>{w.word} · {w.n}</Chip>) : <span className="text-sm text-muted">Nothing stands out</span>}</div>
        </Card>
      </Grid>
      {worst.length > 0 && (
        <Card className="mt-4">
          <h3>Reviews without a reply</h3>
          <p className="text-sm text-muted">Lowest ratings first. Each has a reply to start from: edit it and post it on Google yourself.</p>
          <ol className="mt-3 mb-4 pl-[22px]">
            {worst.map((r, i) => (
              <li key={i + r.text} className="mb-4">
                <div><b>{r.rating ? `${r.rating} \u2605` : 'No rating'}</b> <span>{r.text.slice(0, 280)}{r.text.length > 280 ? '\u2026' : ''}</span></div>
                <ReplyBox review={r} bizName={bizName} />
              </li>
            ))}
          </ol>
        </Card>
      )}
    </>
  );
}
