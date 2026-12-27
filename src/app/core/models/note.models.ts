/** The half of the Notes page something belongs to. */
export type NoteKind = 'NOTE' | 'TODO';

export interface NoteDraft {
  kind: NoteKind;
  title: string;
  body: string;
  done: boolean;
}

export interface Note extends NoteDraft {
  id: number;
  createdAt: string;
  updatedAt: string;
}
