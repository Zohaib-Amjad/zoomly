'use client';
// Content screen: topics from your own searches, a draft checker, and free AI help.
import { useMemo, useRef, useState, type FormEvent } from 'react';
import { readStore, useStored, writeStore } from '../../client/store';
import { checkDraft, questions, topicClusters, type ContentDraft, type DraftResult as Result, type Query, type Topic } from '../../core/content';
import { AiHelp } from '../content/AiHelp';
import { DraftResult } from '../content/DraftResult';
import { Topics } from '../content/Topics';
import { Button, Card, Field, Grid, Input, Notice, PageHead, Row, Section, TextArea } from '../ui';

type Gsc = { site?: string; queries?: Query[] } | null;
type AiSetup = { brand?: { name?: string } } | null;

const EMPTY: ContentDraft = { keyword: '', title: '', draft: '', related: [] };

export default function Content() {
  const [gsc] = useStored<Gsc>('gsc', null);
  const [brandWords] = useStored<string[] | null>('brandWords', null);
  const [aiSetup] = useStored<AiSetup>('aiSetup', null);
  const brand = useMemo(() => brandWords || [aiSetup?.brand?.name || String(gsc?.site || '').replace(/^(sc-domain:|https?:\/\/)/, '').replace(/^www\./, '').split('.')[0]].filter(Boolean), [brandWords, aiSetup, gsc]);
  const topics = useMemo(() => (gsc ? topicClusters(gsc.queries || [], brand).slice(0, 12) : []), [gsc, brand]);
  const qs = useMemo(() => (gsc ? questions(gsc.queries || []).slice(0, 8) : []), [gsc]);

  const saved: ContentDraft = { ...EMPTY, ...readStore<Partial<ContentDraft>>('contentDraft', EMPTY) };
  const [keyword, setKeyword] = useState(saved.keyword);
  const [title, setTitle] = useState(saved.title);
  const [draft, setDraft] = useState(saved.draft);
  const [related, setRelated] = useState(saved.related.join('\n'));
  const [result, setResult] = useState<Result | 'empty' | null>(() => (saved.draft.trim() && saved.keyword ? checkDraft(saved) : null));
  const formRef = useRef<HTMLFormElement>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const outRef = useRef<HTMLDivElement>(null);

  // Saves the form to the browser and returns it, like the old screen did on every action.
  const read = (over: Partial<ContentDraft> = {}): ContentDraft => {
    const d: ContentDraft = {
      keyword: keyword.trim(), title: title.trim(), draft,
      related: related.split('\n').map((s) => s.trim()).filter(Boolean).slice(0, 20), ...over,
    };
    writeStore('contentDraft', d);
    return d;
  };

  const pick = (c: Topic) => {
    const kw = c.queries[0].key, rel = c.queries.slice(1, 16).map((q) => q.key);
    setKeyword(kw); setRelated(rel.join('\n'));
    read({ keyword: kw, related: rel.slice(0, 20) });
    formRef.current?.scrollIntoView({ block: 'start' });
    titleRef.current?.focus({ preventScroll: true });
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const d = read();
    setResult(d.draft.trim() ? checkDraft(d) : 'empty');
    requestAnimationFrame(() => outRef.current?.scrollIntoView({ block: 'start' }));
  };

  return (
    <>
      <PageHead title="Content" lede="Find what to write from the searches you already show up for, then check a draft against its search phrase before you publish it." />
      <Section title="Topics from your searches" className="mt-0">
        <Topics hasData={!!gsc} topics={topics} questions={qs} onPick={pick} />
      </Section>
      <Section title="Check a draft">
        <form ref={formRef} onSubmit={submit}>
          <Card>
            <Grid>
              <Field label="Search phrase to rank for">{(id) => <Input id={id} required placeholder="The search you want to rank for" value={keyword} onChange={(e) => setKeyword(e.target.value)} />}</Field>
              <Field label="Page title">{(id) => <Input id={id} ref={titleRef} placeholder="Your article title" value={title} onChange={(e) => setTitle(e.target.value)} />}</Field>
            </Grid>
            <Field className="mt-3.5" label="Draft" hint="plain text (## for subheadings) or HTML">
              {(id) => <TextArea id={id} className="min-h-[220px]" placeholder="Paste your draft here" value={draft} onChange={(e) => setDraft(e.target.value)} />}
            </Field>
            <Field className="mt-3.5" label="Related searches" hint="one per line, filled in when you pick a topic">
              {(id) => <TextArea id={id} className="min-h-[90px]" value={related} onChange={(e) => setRelated(e.target.value)} />}
            </Field>
            <Row className="mt-3.5">
              <Button type="submit">Check draft</Button>
              <span className="text-sm text-muted">Runs on this page, free. Nothing is sent anywhere.</span>
            </Row>
          </Card>
        </form>
        <div ref={outRef} className="mt-4 scroll-mt-4">
          {result === 'empty' ? <Notice tone="err">Paste a draft first.</Notice> : result && <DraftResult r={result} />}
        </div>
      </Section>
      <Section title="AI writing help">
        <AiHelp read={() => read()} />
      </Section>
    </>
  );
}
