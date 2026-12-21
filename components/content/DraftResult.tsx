'use client';
import { readingLabel, type DraftResult as Result } from '../../core/content';
import { Chip, Grid, Stat } from '../ui';
import { CheckList, scoreTone } from './Checks';

export function DraftResult({ r }: { r: Result }) {
  return (
    <>
      <Grid cols={4}>
        <Stat value={r.score} label="Content score out of 100" tone={scoreTone(r.score)} />
        <Stat value={r.words.toLocaleString('en-US')} label="Words" />
        <Stat value={readingLabel(r.reading)} label={`Reading ease${r.reading !== null ? ` (${r.reading})` : ''}`} />
        <Stat value={r.uses} label="Times the phrase is used" />
      </Grid>
      <CheckList checks={r.checks} className="mt-4" />
      {r.related.length > 0 && (
        <section className="mt-6">
          <h3>Related searches</h3>
          <div className="flex flex-wrap gap-2">
            {r.related.map((x) => <Chip key={x.term} bad={!x.covered}>{x.covered ? '\u2713 ' : ''}{x.term}</Chip>)}
          </div>
          <p className="text-sm text-muted">Green ones are covered in the draft. Red ones are not mentioned yet.</p>
        </section>
      )}
    </>
  );
}
