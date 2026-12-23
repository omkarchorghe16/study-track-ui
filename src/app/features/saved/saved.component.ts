import { QuestionFilterComponent } from '../../shared/components/question-filter/question-filter.component';
import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { QuestionFilter, SavedPage, difficultyLabel } from '../../core/models/item.models';
import { apiErrorMessage } from '../../core/services/api-error';
import { ItemsService } from '../../core/services/items.service';
import { RichContentComponent } from '../../shared/components/rich-content/rich-content.component';
import { ShellComponent } from '../../shared/components/shell/shell.component';
import { ErrorBannerComponent } from '../../shared/ui/error-banner.component';
import { EmptyStateComponent } from '../../shared/ui/empty-state.component';

/** Bookmarked questions and questions with notes, from every topic. */
@Component({
  selector: 'app-saved',
  standalone: true,
  imports: [QuestionFilterComponent, EmptyStateComponent, ErrorBannerComponent, ShellComponent, RouterLink, RichContentComponent],
  template: `
    <app-shell>
      <section class="page-shell">
        <header class="page-header">
          <div>
            <h1>Saved</h1>
            <p>Questions you bookmarked or wrote notes on.</p>
          </div>
        </header>

        <app-question-filter [filter]="filter()" (filterChange)="narrow($event)"></app-question-filter>
        @if (loadError()) {
          <app-error-banner [message]="loadError()" [retryable]="true" (retry)="load(0)" />
        }
        @if (saved(); as page) {
          @if (page.items.length === 0) {
            <app-empty-state
              ><p>
                {{
                  filter().difficulty || filter().kind
                    ? 'Nothing saved matches these filters.'
                    : 'Nothing saved yet. Press Bookmark on a question, or add notes to it.'
                }}
              </p>
              <a class="btn btn-primary" routerLink="/topics">Go to topics</a></app-empty-state
            >
          } @else {
            <ul class="saved-list">
              @for (item of page.items; track item.id) {
                <li class="card saved">
                  <p class="where">
                    {{ item.topicName }} › {{ item.subtopicName }}
                    <span class="badge" [class]="item.difficulty.toLowerCase()">{{ difficultyLabel(item.difficulty) }}</span>
                    @if (item.bookmarked) {
                      <span>★ Bookmarked</span>
                    }
                  </p>
                  <h2>
                    <a [routerLink]="['/subtopics', item.subtopicId, 'study']" [queryParams]="{ item: item.id }">{{ item.title }}</a>
                  </h2>
                  @if (item.notesHtml) {
                    <app-rich-content [html]="item.notesHtml"></app-rich-content>
                  }
                </li>
              }
            </ul>
            @if (page.totalPages > 1) {
              <nav class="actions-row" aria-label="Saved pages">
                <button type="button" class="btn btn-small" [disabled]="page.page === 0" (click)="load(page.page - 1)">Previous</button>
                <span>Page {{ page.page + 1 }} of {{ page.totalPages }}</span>
                <button type="button" class="btn btn-small" [disabled]="page.page + 1 >= page.totalPages" (click)="load(page.page + 1)">
                  Next
                </button>
              </nav>
            }
          }
        } @else if (!loadError()) {
          <p class="skeleton" role="status">Loading saved questions…</p>
        }
      </section>
    </app-shell>
  `,
  styles: [
    `
      .saved-list {
        list-style: none;
        margin: 0 0 16px;
        padding: 0;
        display: grid;
        gap: 12px;
      }
      .saved {
        padding: 16px;
      }
      .where {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 8px;
        margin: 0 0 6px;
        color: var(--muted);
        font-size: 0.75rem;
      }
      h2 {
        margin: 0;
        font-size: 0.95rem;
      }
      h2 a:hover {
        color: var(--accent);
      }
    `,
  ],
})
export class SavedComponent {
  private readonly itemsService = inject(ItemsService);

  protected readonly difficultyLabel = difficultyLabel;
  protected readonly saved = signal<SavedPage | null>(null);
  protected readonly loadError = signal<string | null>(null);

  protected readonly filter = signal<QuestionFilter>({});

  constructor() {
    this.load(0);
  }

  protected narrow(filter: QuestionFilter): void {
    this.filter.set(filter);
    this.load(0);
  }

  protected load(page: number): void {
    this.loadError.set(null);
    this.itemsService.listSavedItems(page, this.filter()).subscribe({
      next: (result) => this.saved.set(result),
      error: (error: unknown) => this.loadError.set(apiErrorMessage(error, 'Could not load your saved questions.')),
    });
  }
}
