import { NoteDraft } from '../../core/models/note.models';

/** One line of a note, which is one small to-do. */
export interface Line {
  id: number;
  text: string;
  done: boolean;
}

export interface NoteCard {
  /** Stays the same when a new note gets its id. */
  key: number;
  id: number | null;
  lines: Line[];
  /** What the API last confirmed, to know whether there is anything to save. */
  saved: NoteDraft;
  state: 'idle' | 'saving' | 'saved' | 'failed';
}

/** A ticked line is kept with this in front of it, so a note stays plain text. */
export const TICKED = '[x] ';
const MAX_BODY = 20000;

const bodyOf = (lines: readonly Line[]): string => lines.map((line) => (line.done ? TICKED + line.text : line.text)).join('\n');

/** A note is done when everything written in it is ticked. */
export function draftOf(card: Pick<NoteCard, 'lines'>): NoteDraft {
  const written = card.lines.filter((line) => line.text.trim());
  return { title: '', body: bodyOf(card.lines).slice(0, MAX_BODY), done: written.length > 0 && written.every((line) => line.done) };
}

export function isChanged(card: NoteCard): boolean {
  const draft = draftOf(card);
  return draft.body !== card.saved.body || draft.done !== card.saved.done;
}
