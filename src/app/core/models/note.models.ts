export interface NoteDraft {
  title: string;
  body: string;
  done: boolean;
}

export interface Note extends NoteDraft {
  id: number;
  createdAt: string;
  updatedAt: string;
}
