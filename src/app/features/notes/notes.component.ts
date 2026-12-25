import { DOCUMENT } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { EMPTY, expand, reduce } from 'rxjs';
import { SavedItem } from '../../core/models/item.models';
import { apiErrorMessage } from '../../core/services/api-error';
import { ItemsService } from '../../core/services/items.service';
import { QuickNotesComponent } from './quick-notes.component';
import { RichContentComponent } from '../../shared/components/rich-content/rich-content.component';
import { ShellComponent } from '../../shared/components/shell/shell.component';
import { ErrorBannerComponent } from '../../shared/ui/error-banner.component';
import { EmptyStateComponent } from '../../shared/ui/empty-state.component';

/** The user's own notes, then every note kept on a question (downloadable as a single HTML file). */
@Component({
  selector: 'app-notes',
  standalone: true,
  imports: [EmptyStateComponent, ErrorBannerComponent, QuickNotesComponent, ShellComponent, RouterLink, RichContentComponent],
  template: `
    <app-shell>
      <section class="page-shell notes">
        <header class="page-header">
          <div>
            <h1>Notes</h1>
            <p>Your own notes and to-dos, and what you noted on questions.</p>
          </div>
          @if (notes()?.length) {
            <button type="button" class="btn" (click)="download()">Export</button>
          }
        </header>
        <app-quick-notes />
        <h2 class="section">Notes on questions</h2>
        @if (error()) {
          <app-error-banner [message]="error()" [retryable]="true" (retry)="load()" />
        } @else if (notes(); as list) {
          @for (note of list; track note.id) {
            <article class="card">
              <p class="text-muted">{{ note.topicName }} › {{ note.subtopicName }}</p>
              <h3>
                <a [routerLink]="['/items', note.id]">{{ note.title }}</a>
              </h3>
              <app-rich-content [html]="note.notesHtml ?? ''"></app-rich-content>
            </article>
          } @empty {
            <app-empty-state><p>No notes on questions yet. Add one on any question.</p></app-empty-state>
          }
        } @else {
          <p class="skeleton" role="status">Loading your notes…</p>
        }
      </section>
    </app-shell>
  `,
  styles: [
    `
      .notes {
        max-width: var(--reading-width, 860px);
        margin: 0 auto;
      }
      article {
        padding: 18px;
        margin-bottom: 12px;
      }
      article p {
        margin: 0;
        font-size: var(--text-xs);
      }
      h3 {
        margin: 4px 0 10px;
      }
      .section {
        margin: 0 0 12px;
      }
    `,
  ],
})
export class NotesComponent {
  private readonly itemsService = inject(ItemsService);
  private readonly document = inject(DOCUMENT);

  protected readonly notes = signal<SavedItem[] | null>(null);
  protected readonly error = signal<string | null>(null);

  constructor() {
    this.load();
  }

  protected load(): void {
    this.error.set(null);
    this.notes.set(null);
    this.itemsService
      .listNotedItems()
      .pipe(
        expand((result) => (result.page + 1 < result.totalPages ? this.itemsService.listNotedItems(result.page + 1) : EMPTY)),
        reduce((all, result) => [...all, ...result.items], [] as SavedItem[]),
      )
      .subscribe({
        next: (notes) => this.notes.set(notes),
        error: (error: unknown) => this.error.set(apiErrorMessage(error, 'Could not load your notes.')),
      });
  }

  /** The notes were sanitised by the API when saved; titles and names are plain text and escaped here. */
  protected download(): void {
    const escape = (text: string) => text.replace(/[&<>]/g, (char) => (char === '&' ? '&amp;' : char === '<' ? '&lt;' : '&gt;'));
    const body = (this.notes() ?? [])
      .map(
        (note) =>
          `<h2>${escape(note.title)}</h2><p><em>${escape(note.topicName)} › ${escape(note.subtopicName)}</em></p>${note.notesHtml ?? ''}`,
      )
      .join('\n');
    const url = URL.createObjectURL(
      new Blob([`<!doctype html><meta charset="utf-8"><title>StudyTrack notes</title>\n${body}`], { type: 'text/html' }),
    );
    const link = this.document.createElement('a');
    link.href = url;
    link.download = 'studytrack-notes.html';
    link.click();
    URL.revokeObjectURL(url);
  }
}
