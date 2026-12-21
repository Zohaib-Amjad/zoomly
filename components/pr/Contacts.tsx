'use client';
// Media contacts kept on this device (zoomly:prContacts), with a form to add one and a CSV download.
import { useState, type FormEvent, type RefObject } from 'react';
import { download } from '../../client/store';
import { toCsv } from '../../core/format';
import { Button, Card, Field, Grid, Input, Muted, Row, TableWrap } from '../ui';

export type Contact = { id: string; name: string; outlet: string; email: string; beat: string; last: string; notes: string };
export type ContactDraft = Omit<Contact, 'id'>;
export const EMPTY_CONTACT: ContactDraft = { name: '', outlet: '', email: '', beat: '', last: '', notes: '' };

export function ContactForm({ draft, setDraft, onAdd, formRef, nameRef }: {
  draft: ContactDraft; setDraft: (d: ContactDraft) => void; onAdd: (c: Contact) => void;
  formRef: RefObject<HTMLFormElement | null>; nameRef: RefObject<HTMLInputElement | null>;
}) {
  const set = (k: keyof ContactDraft) => (e: { target: { value: string } }) => setDraft({ ...draft, [k]: e.target.value });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    onAdd({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name: draft.name.trim().slice(0, 100), outlet: draft.outlet.trim().slice(0, 100), email: draft.email.trim().slice(0, 200), beat: draft.beat.trim().slice(0, 200), last: draft.last, notes: draft.notes.trim().slice(0, 500) });
    setDraft(EMPTY_CONTACT);
  };
  return (
    <form ref={formRef} onSubmit={submit}>
      <Card>
        <Grid cols={3}>
          <Field label="Name">{(id) => <Input id={id} ref={nameRef} required value={draft.name} onChange={set('name')} />}</Field>
          <Field label="Outlet">{(id) => <Input id={id} value={draft.outlet} onChange={set('outlet')} />}</Field>
          <Field label="Email">{(id) => <Input id={id} type="email" value={draft.email} onChange={set('email')} />}</Field>
          <Field label="Covers">{(id) => <Input id={id} value={draft.beat} onChange={set('beat')} placeholder="Topics they write about" />}</Field>
          <Field label="Last contact">{(id) => <Input id={id} type="date" value={draft.last} onChange={set('last')} />}</Field>
          <Field label="Notes">{(id) => <Input id={id} value={draft.notes} onChange={set('notes')} />}</Field>
        </Grid>
        <Row className="mt-2.5">
          <Button type="submit">Add contact</Button>
          <span className="text-sm text-muted">Kept on this device. Zoomly doesn{'\u2019'}t email anyone.</span>
        </Row>
      </Card>
    </form>
  );
}

export function ContactList({ list, onRemove }: { list: Contact[]; onRemove: (id: string) => void }) {
  const [blocked, setBlocked] = useState(false);
  if (!list.length) return <Muted small>No contacts yet.</Muted>;
  const csv = () => toCsv(['name', 'outlet', 'email', 'covers', 'last_contact', 'notes'], list.map((c) => [c.name, c.outlet, c.email, c.beat, c.last, c.notes]));
  return (
    <>
      <TableWrap>
        <table>
          <thead><tr><th scope="col">Name</th><th scope="col">Outlet</th><th scope="col">Email</th><th scope="col">Covers</th><th scope="col" className="num">Last contact</th><th scope="col">Notes</th><th scope="col"><span className="sr-only">Remove</span></th></tr></thead>
          <tbody>
            {list.map((c) => (
              <tr key={c.id}>
                <td>{c.name}</td>
                <td>{c.outlet}</td>
                <td>{c.email && <a href={`mailto:${c.email}`}>{c.email}</a>}</td>
                <td>{c.beat}</td>
                <td className="num whitespace-nowrap">{c.last || '\u2013'}</td>
                <td className="max-w-[260px]">{c.notes}</td>
                <td><Button kind="ghost" small onClick={() => onRemove(c.id)}>Remove</Button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </TableWrap>
      <Row className="mt-2.5">
        <Button kind="ghost" small onClick={() => setBlocked(!download('zoomly-media-contacts.csv', csv()))}>{blocked ? 'Download blocked' : 'Download contacts as CSV'}</Button>
      </Row>
    </>
  );
}
