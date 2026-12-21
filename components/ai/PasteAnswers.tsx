'use client';
// Free route: the person asks each model on its own website and pastes the answer back.
import { forwardRef, useState } from 'react';
import { engineName } from '../../core/ai';
import { Button, Card, CopyButton, Row } from '../ui';

export type Job = { prompt: string; engine: string };

const OPEN: Record<string, string> = { chatgpt: 'https://chatgpt.com/', gemini: 'https://gemini.google.com/', claude: 'https://claude.ai/new', perplexity: 'https://www.perplexity.ai/' };

type Props = { jobs: Job[]; onDone: (answers: string[]) => void };

export const PasteAnswers = forwardRef<HTMLDivElement, Props>(function PasteAnswers({ jobs, onDone }, ref) {
  const [answers, setAnswers] = useState<string[]>(() => jobs.map(() => ''));
  return (
    <div ref={ref} className="mt-8">
      <Card>
        <h2>Paste the answers</h2>
        <p className="text-sm text-muted">For each question, open the AI model&rsquo;s website, ask the question in a new chat, copy its whole answer and paste it here. Leave a box empty to skip it. Nothing is sent anywhere: Zoomly reads the text on this page.</p>
        <ol className="mt-3 mb-4 pl-[22px]">
          {jobs.map((j, i) => {
            const name = engineName(j.engine);
            return (
              <li key={j.engine + '\u0000' + j.prompt} className="mb-4">
                <Row className="mb-1.5">
                  <b>{name}</b><span>{j.prompt}</span>
                  <CopyButton text={j.prompt} label="Copy question" />
                  {OPEN[j.engine] && <a className="text-sm" href={OPEN[j.engine]} target="_blank" rel="noopener noreferrer">Open {name}</a>}
                </Row>
                <textarea aria-label={`${name}'s answer to: ${j.prompt}`} placeholder={`Paste ${name}'s answer here`} value={answers[i]}
                  onChange={(e) => { const v = e.target.value; setAnswers((a) => a.map((x, k) => (k === i ? v : x))); }}
                  className="min-h-[130px] w-full rounded-xl border-[1.5px] border-line bg-white px-3.5 py-2.5 text-[15px] leading-normal" />
              </li>
            );
          })}
        </ol>
        <Button onClick={() => onDone(answers)}>See results</Button>
      </Card>
    </div>
  );
});
