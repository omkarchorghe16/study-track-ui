import { ReportAnswerComponent } from '../../shared/components/report-answer/report-answer.component';
import { ChoiceListComponent } from '../../shared/components/choice-list/choice-list.component';
import { Component, computed, effect, inject, input, numberAttribute, signal, untracked } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { ItemProgress, StudyItem, difficultyLabel, itemTypeLabel } from '../../core/models/item.models';
import { flattenSubtopics } from '../../core/models/subtopic.models';
import { apiErrorMessage } from '../../core/services/api-error';
import { AdminAccessService } from '../../core/services/admin-access.service';
import { ItemsService } from '../../core/services/items.service';
import { ToastService } from '../../core/services/toast.service';
import { ProgressService } from '../../core/services/progress.service';
import { TopicsService } from '../../core/services/topics.service';
import { SubtopicsService } from '../../core/services/subtopics.service';
import { ConfirmDialogComponent } from '../../shared/components/confirm-dialog/confirm-dialog.component';
import { RichContentComponent } from '../../shared/components/rich-content/rich-content.component';
import { ShellComponent } from '../../shared/components/shell/shell.component';
import { ItemProgressPanelComponent } from './item-progress-panel.component';
import { ErrorBannerComponent } from '../../shared/ui/error-banner.component';
import { CopyButtonComponent } from '../../shared/ui/copy-button.component';
import { ListenButtonComponent } from '../../shared/ui/listen-button.component';

/**
 * Reading view of one item: progress controls, question, answer and notes, previous/next in its subtopic.
 * Opening an item saves it as the topic's resume point.
 */
@Component({
  selector: 'app-item-view',
  standalone: true,
  imports: [
    ReportAnswerComponent,
    ChoiceListComponent,
    ErrorBannerComponent,
    CopyButtonComponent,
    ListenButtonComponent,
    ShellComponent,
    RouterLink,
    RichContentComponent,
    ConfirmDialogComponent,
    ItemProgressPanelComponent,
  ],
  template: `
    <app-shell>
      <article class="page-shell item-page">
        @if (loadError()) {
          <app-error-banner [message]="loadError()" />
          <a class="btn" routerLink="/topics">Back to topics</a>
        } @else if (item(); as item) {
          <nav class="breadcrumbs" aria-label="Breadcrumb">
            <a routerLink="/topics">Topics</a><span aria-hidden="true">›</span>
            <a [routerLink]="['/topics', item.topicId]">{{ topicName() ?? 'Topic' }}</a><span aria-hidden="true">›</span>
            <a [routerLink]="['/topics', item.topicId]" [queryParams]="{ subtopic: item.subtopicId }">{{ subtopicPath() ?? 'Subtopic' }}</a>
          </nav>
          <header class="page-header">
            <div>
              <h1>{{ item.title }}</h1>
              <div class="item-meta">
                <span>{{ itemTypeLabel(item.itemType) }}</span>
                <span class="badge" [class]="item.difficulty.toLowerCase()">{{ difficultyLabel(item.difficulty) }}</span>
                @for (tag of item.tags; track tag) {
                  <span class="tag-chip">{{ tag }}</span>
                }
              </div>
            </div>
            <div class="actions-row">
              @if (access.isAdmin() || item.itemType === 'NOTE') {
                <a class="btn btn-edit" [routerLink]="['/items', item.id, 'edit']">Edit</a>
                <button type="button" class="btn btn-danger" (click)="confirmingDelete.set(true)">Delete</button>
              }
            </div>
          </header>

          <app-item-progress-panel
            [itemId]="item.id"
            [progress]="item.progress"
            (changed)="onProgressChanged($event)"
          ></app-item-progress-panel>

          @if (item.questionHtml) {
            <section class="card block" aria-labelledby="question-heading">
              <h2 id="question-heading" class="eyebrow">Question</h2>
              <app-rich-content [html]="item.questionHtml"></app-rich-content>
            </section>
          }
          @if (item.choices?.length) {
            <app-choice-list [choices]="item.choices!" [correct]="item.correctOption" [revealed]="true"></app-choice-list>
          }
          @if (item.itemType === 'QUESTION' || item.answerHtml) {
            <section class="card block" aria-labelledby="answer-heading">
              <h2 id="answer-heading" class="eyebrow">Answer</h2>
              @if (item.answerHtml) {
                <app-listen-button [source]="answer" what="the answer" />
                <app-copy-button [source]="answer" what="the answer" />
              }
              <div #answer>
                <app-rich-content [html]="item.answerHtml" emptyText="No answer yet."></app-rich-content>
                @if (item.explanationHtml) {
                  <details class="explain-more">
                    <summary>Explain more</summary>
                    <app-rich-content [html]="item.explanationHtml"></app-rich-content>
                  </details>
                }
              </div>
            </section>
          }
          <app-report-answer [itemId]="item.id"></app-report-answer>
          @if (item.notesHtml) {
            <section class="card block" aria-labelledby="notes-heading">
              <h2 id="notes-heading" class="eyebrow">Notes</h2>
              <app-rich-content [html]="item.notesHtml"></app-rich-content>
            </section>
          }

          <nav class="prev-next" aria-label="Items in this subtopic">
            @if (item.previousItemId) {
              <a class="btn" [routerLink]="['/items', item.previousItemId]">← Previous</a>
            } @else {
              <span></span>
            }
            @if (item.nextItemId) {
              <a class="btn" [routerLink]="['/items', item.nextItemId]">Next →</a>
            }
          </nav>
        } @else {
          <p class="skeleton" role="status">Loading item…</p>
        }
      </article>
      <app-confirm-dialog
        [open]="confirmingDelete()"
        heading="Delete item?"
        [busy]="deleteBusy()"
        [error]="deleteError()"
        [message]="'“' + (item()?.title ?? '') + '” will be deleted. This cannot be undone.'"
        (confirmed)="deleteItem()"
        (cancelled)="confirmingDelete.set(false)"
      ></app-confirm-dialog>
    </app-shell>
  `,
  styles: [
    `
      .item-page {
        max-width: 900px;
      }
      .block {
        padding: 18px 20px;
        margin-bottom: 14px;
      }
      .block h2 {
        margin: 0 0 10px;
      }
      .item-meta {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 6px;
        margin-top: 10px;
        color: var(--muted);
        font-size: var(--text-xs);
      }
      .prev-next {
        display: flex;
        justify-content: space-between;
        gap: 12px;
        margin-top: 20px;
      }
    `,
  ],
})
export class ItemViewComponent {
  protected readonly access = inject(AdminAccessService);
  private readonly itemsService = inject(ItemsService);
  private readonly toastService = inject(ToastService);
  private readonly progressService = inject(ProgressService);
  private readonly topicsService = inject(TopicsService);
  private readonly subtopicsService = inject(SubtopicsService);
  private readonly router = inject(Router);

  /** Route parameter :id. */
  readonly id = input.required({ transform: numberAttribute });

  protected readonly itemTypeLabel = itemTypeLabel;
  protected readonly difficultyLabel = difficultyLabel;

  protected readonly item = signal<StudyItem | null>(null);
  protected readonly loadError = signal<string | null>(null);
  protected readonly topicName = signal<string | null>(null);
  private readonly subtopicPaths = signal<ReadonlyMap<number, string>>(new Map());
  protected readonly subtopicPath = computed(() => {
    const item = this.item();
    return item ? (this.subtopicPaths().get(item.subtopicId) ?? null) : null;
  });

  protected readonly confirmingDelete = signal(false);
  protected readonly deleteBusy = signal(false);
  protected readonly deleteError = signal<string | null>(null);

  private loadedTopicId: number | null = null;

  constructor() {
    effect(() => {
      const itemId = this.id();
      untracked(() => this.loadItem(itemId));
    });
  }

  protected onProgressChanged(progress: ItemProgress): void {
    this.item.update((item) => (item ? { ...item, progress } : item));
  }

  protected deleteItem(): void {
    const item = this.item();
    if (!item) {
      return;
    }
    this.deleteBusy.set(true);
    this.itemsService.deleteItem(item.id).subscribe({
      next: () => {
        this.deleteBusy.set(false);
        this.confirmingDelete.set(false);
        this.toastService.showSuccess(`Item “${item.title}” deleted.`);
        this.router.navigate(['/topics', item.topicId], { queryParams: { subtopic: item.subtopicId, view: 'questions' } });
      },
      error: (error: unknown) => {
        this.deleteBusy.set(false);
        this.deleteError.set(apiErrorMessage(error, 'Could not delete the item.'));
      },
    });
  }

  private loadItem(itemId: number): void {
    this.loadError.set(null);
    this.itemsService.getItem(itemId).subscribe({
      next: (item) => {
        this.item.set(item);
        this.loadNames(item.topicId);
        // Best effort: a failed save only means "Continue" points at the previous place.
        this.progressService.saveResumePoint(item.topicId, item.subtopicId, item.id).subscribe({ error: () => undefined });
      },
      error: (error: unknown) => this.loadError.set(apiErrorMessage(error, 'Could not load this item.')),
    });
  }

  /** Topic name and subtopic paths for the breadcrumb; loaded once per topic. */
  private loadNames(topicId: number): void {
    if (this.loadedTopicId === topicId) {
      return;
    }
    this.loadedTopicId = topicId;
    forkJoin([this.topicsService.getTopic(topicId), this.subtopicsService.listSubtopicTree(topicId)]).subscribe({
      next: ([topic, tree]) => {
        this.topicName.set(topic.name);
        this.subtopicPaths.set(new Map(flattenSubtopics(tree).map((option) => [option.id, option.path])));
      },
      // The breadcrumb falls back to generic labels; the item itself is already shown.
      error: () => (this.loadedTopicId = null),
    });
  }
}
