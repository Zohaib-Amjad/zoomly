'use client';
import type { Query, Topic, TopicAction } from '../../core/content';
import { fmt } from '../../core/format';
import { Button, Card, LinkButton, TableWrap, Tag } from '../ui';

const ACTIONS: Record<TopicAction, [string, string]> = { write: ['Write a page', 'You show up past page 1'], improve: ['Improve a page', 'You are close to the top 3'], keep: ['Keep fresh', 'You already rank well'] };

export function Topics({ hasData, topics, questions, onPick }: { hasData: boolean; topics: Topic[]; questions: Query[]; onPick: (t: Topic) => void }) {
  if (!hasData) {
    return (
      <Card soft>
        <h3>Add Search Console first</h3>
        <p className="text-muted">Topic ideas come from the searches you already appear for. Search Console is free.</p>
        <LinkButton kind="ghost" href="#search-console">Add Search Console</LinkButton>
      </Card>
    );
  }
  return (
    <>
      <TableWrap>
        <table>
          <thead>
            <tr>
              <th scope="col">Topic</th><th scope="col" className="num">Impressions</th><th scope="col" className="num">Clicks</th>
              <th scope="col" className="num">Avg. position</th><th scope="col">Next step</th><th scope="col"><span className="sr-only">Action</span></th>
            </tr>
          </thead>
          <tbody>
            {topics.map((c) => (
              <tr key={c.topic}>
                <td>
                  <b>{c.topic}</b>
                  <div className="text-sm text-muted">{c.queries.slice(0, 3).map((q) => q.key).join(' · ')}{c.queries.length > 3 ? ` · +${c.queries.length - 3} more` : ''}</div>
                </td>
                <td className="num">{fmt(c.impressions)}</td>
                <td className="num">{fmt(c.clicks)}</td>
                <td className="num">{c.position.toFixed(1)}</td>
                <td><span title={ACTIONS[c.action][1]}><Tag live={c.action === 'keep'}>{ACTIONS[c.action][0]}</Tag></span></td>
                <td><Button kind="ghost" small onClick={() => onPick(c)} aria-label={`Check a draft for ${c.topic}`}>Check a draft</Button></td>
              </tr>
            ))}
            {!topics.length && <tr><td colSpan={6} className="text-muted">No topics found in this data.</td></tr>}
          </tbody>
        </table>
        <p className="text-sm text-muted">Searches are grouped by their main word, leaving out your brand. &ldquo;Write a page&rdquo; means Google shows you past page 1 for these searches, so a page made for them could win clicks.</p>
      </TableWrap>
      {questions.length > 0 && (
        <Card className="mt-4">
          <h3>Questions people ask</h3>
          <ul className="m-0 pl-5">
            {questions.map((q) => <li key={q.key} className="my-1">{q.key} <span className="text-sm text-muted">{fmt(q.impressions)} impressions, position {q.position.toFixed(1)}</span></li>)}
          </ul>
          <p className="text-sm text-muted">Answer these in a FAQ section or their own pages.</p>
        </Card>
      )}
    </>
  );
}
