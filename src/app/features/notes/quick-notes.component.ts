import { Component, DestroyRef, ElementRef, Injector, afterNextRender, inject, signal } from '@angular/core';
import { Note, NoteDraft } from '../../core/models/note.models';
import { apiErrorMessage } from '../../core/services/api-error';
import { NotesService } from '../../core/services/notes.service';
import { ToastService } from '../../core/services/toast.service';
import { ConfirmDialogComponent } from '../../shared/components/confirm-dialog/confirm-dialog.component';
import { ErrorBannerComponent } from '../../shared/ui/error-banner.component';

/** A pause in typing this long saves the note; leaving the field saves at once. */
export const SAVE_PAUSE_MS = 1000;
/** This many squares are always there to write in; "Add note" gives more. */
const SQUARES = 6;

interface NoteCard extends NoteDraft {
  /** Stays the same when a new note gets its id. */
  key: number;
  id: number | null;
  /** What the API last confirmed, to know whether there is anything to save. */
  saved: NoteDraft;
  state: 'idle' | 'saving' | 'saved' | 'failed';
}

const draftOf = (note: NoteDraft): NoteDraft => ({ title: note.title, body: note.body, done: note.done });
const isChanged = (card: NoteCard): boolean =>
  card.title !== card.saved.title || card.body !== card.saved.body || card.done !== card.saved.done;

/** The user's own notes and to-dos, saved as they are written. */
@Component({
  selector: 'app-quick-notes',
  standalone: true,
  imports: [ConfirmDialogComponent, ErrorBannerComponent],
  host: { '(window:beforeunload)': 'warnIfUnsaved($event)' },
  template: `
    <div class="head">
      <h2>My notes</h2>
      <button type="button" class="btn btn-primary" [disabled]="!notes()" (click)="add()">Add note</button>
    </div>
    @if (error()) {
      <app-error-banner [message]="error()" [retryable]="true" (retry)="load()" />
    } @else if (notes(); as list) {
      <div class="squares">
        @for (note of list; track note.key) {
          <article class="card" [class.done]="note.done">
            <div class="row">
              <input
                type="checkbox"
                [checked]="note.done"
                [disabled]="isBlank(note)"
                [attr.aria-label]="'Done: note ' + ($index + 1)"
                (change)="toggle(note.key)"
              />
              <span class="status text-muted" aria-live="polite">
                @switch (note.state) {
                  @case ('saving') {
                    Saving…
                  }
                  @case ('saved') {
                    Saved
                  }
                  @case ('failed') {
                    <span class="load-error">Not saved.</span>
                    <button type="button" class="btn btn-small" (click)="save(note.key)">Try again</button>
                  }
                }
              </span>
              @if (!isBlank(note) || list.length > squares) {
                <button
                  type="button"
                  class="btn btn-small btn-danger"
                  [attr.aria-label]="'Delete note ' + ($index + 1)"
                  (click)="askDelete(note)"
                >
                  Delete
                </button>
              }
            </div>
            <textarea
              class="input"
              maxlength="20000"
              placeholder="Type or paste anything"
              [attr.aria-label]="'Note ' + ($index + 1)"
              [attr.data-key]="note.key"
              [value]="note.body"
              (input)="edit(note.key, $event)"
              (blur)="save(note.key)"
            ></textarea>
          </article>
        }
      </div>
    } @else {
      <p class="skeleton" role="status">Loading your notes…</p>
    }
    <app-confirm-dialog
      [open]="toDelete() !== null"
      heading="Delete note?"
      message="This note is removed for good."
      (cancelled)="toDelete.set(null)"
      (confirmed)="confirmDelete()"
    />
  `,
  styles: [
    `
      :host {
        display: block;
        margin-bottom: 24px;
      }
      .head,
      .row {
        display: flex;
        align-items: center;
        gap: 8px;
      }
      .head {
        justify-content: space-between;
        margin-bottom: 12px;
      }
      .squares {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
        gap: 12px;
      }
      article {
        display: flex;
        flex-direction: column;
        gap: 8px;
        aspect-ratio: 1;
        padding: 14px;
      }
      .row {
        min-height: 32px;
      }
      .status {
        flex: 1;
        font-size: var(--text-xs);
      }
      textarea {
        flex: 1;
        width: 100%;
        resize: none;
        font-family: inherit;
      }
      .done textarea {
        color: var(--muted);
        text-decoration: line-through;
      }
    `,
  ],
})
export class QuickNotesComponent {
  private readonly notesService = inject(NotesService);
  private readonly toastService = inject(ToastService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  protected readonly notes = signal<NoteCard[] | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly toDelete = signal<number | null>(null);
  protected readonly squares = SQUARES;
  private readonly timers = new Map<number, ReturnType<typeof setTimeout>>();
  private readonly deleted = new Set<number>();
  private nextKey = 0;

  constructor() {
    this.load();
    // Leaving the page saves what a pause or a blur has not yet.
    inject(DestroyRef).onDestroy(() => [...this.timers.keys()].forEach((key) => this.save(key)));
  }

  protected load(): void {
    this.error.set(null);
    this.notes.set(null);
    this.notesService.listNotes().subscribe({
      // The API lists the newest first; oldest first keeps a note in the square it was written in.
      next: (notes) => this.notes.set(this.filled([...notes].reverse().map((note) => this.toCard(note)))),
      error: (error: unknown) => this.error.set(apiErrorMessage(error, 'Could not load your notes.')),
    });
  }

  /** An empty square that was never saved. */
  protected isBlank(note: NoteCard): boolean {
    return note.id === null && !note.body.trim() && !note.done;
  }

  protected add(): void {
    const card = this.blank();
    this.notes.update((list) => [...(list ?? []), card]);
    afterNextRender(() => this.host.nativeElement.querySelector<HTMLTextAreaElement>(`textarea[data-key="${card.key}"]`)?.focus(), {
      injector: this.injector,
    });
  }

  protected edit(key: number, event: Event): void {
    const state = this.find(key)?.state === 'saving' ? 'saving' : 'idle';
    this.patch(key, { body: (event.target as HTMLTextAreaElement).value, state });
    clearTimeout(this.timers.get(key));
    this.timers.set(
      key,
      setTimeout(() => this.save(key), SAVE_PAUSE_MS),
    );
  }

  protected toggle(key: number): void {
    const card = this.find(key);
    if (card) {
      this.patch(key, { done: !card.done });
      this.save(key);
    }
  }

  /** One request at a time per note; what changes meanwhile is sent when it returns. */
  protected save(key: number): void {
    clearTimeout(this.timers.get(key));
    this.timers.delete(key);
    const card = this.find(key);
    if (!card || card.state === 'saving' || !isChanged(card)) {
      return;
    }
    const draft = draftOf(card);
    this.patch(key, { state: 'saving' });
    const request = card.id === null ? this.notesService.createNote(draft) : this.notesService.updateNote(card.id, draft);
    request.subscribe({
      next: (note) => {
        if (this.deleted.has(key)) {
          this.remove(note.id);
          return;
        }
        this.patch(key, { id: note.id, saved: draft, state: 'saved' });
        this.save(key);
      },
      error: () => this.patch(key, { state: 'failed' }),
    });
  }

  /** An empty note goes without asking. */
  protected askDelete(card: NoteCard): void {
    if (card.body.trim()) {
      this.toDelete.set(card.key);
    } else {
      this.discard(card.key);
    }
  }

  protected confirmDelete(): void {
    const key = this.toDelete();
    this.toDelete.set(null);
    if (key !== null) {
      this.discard(key);
    }
  }

  protected warnIfUnsaved(event: Event): void {
    if (this.notes()?.some((card) => isChanged(card))) {
      event.preventDefault();
    }
  }

  private discard(key: number): void {
    const card = this.find(key);
    if (!card) {
      return;
    }
    clearTimeout(this.timers.get(key));
    this.timers.delete(key);
    this.notes.update((list) => this.filled((list ?? []).filter((each) => each.key !== key)));
    if (card.state === 'saving') {
      // Deleted when the save returns, so a note still being created does not stay behind.
      this.deleted.add(key);
    } else if (card.id !== null) {
      this.remove(card.id);
    }
  }

  private remove(id: number): void {
    this.notesService.deleteNote(id).subscribe({
      error: (error: unknown) => {
        this.toastService.showError(apiErrorMessage(error, 'Could not delete the note.'));
        this.load();
      },
    });
  }

  /** A note has one box; a title written before that becomes its first line with the next change. */
  private toCard(note: Note): NoteCard {
    const draft = { title: '', body: [note.title, note.body].filter(Boolean).join('\n'), done: note.done };
    return { ...draft, key: this.nextKey++, id: note.id, saved: draft, state: 'idle' };
  }

  private blank(): NoteCard {
    const draft = { title: '', body: '', done: false };
    return { ...draft, key: this.nextKey++, id: null, saved: draft, state: 'idle' };
  }

  private filled(list: NoteCard[]): NoteCard[] {
    return [...list, ...Array.from({ length: Math.max(0, SQUARES - list.length) }, () => this.blank())];
  }

  private find(key: number): NoteCard | undefined {
    return this.notes()?.find((card) => card.key === key);
  }

  private patch(key: number, changes: Partial<NoteCard>): void {
    this.notes.update((list) => (list ?? []).map((card) => (card.key === key ? { ...card, ...changes } : card)));
  }
}
