import { AdminService } from '../../core/services/admin.service';
import { ConfirmDialogComponent } from '../../shared/components/confirm-dialog/confirm-dialog.component';
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { concatMap, from, tap } from 'rxjs';
import { DraftUpdate, QUESTION_TYPE_LABELS, QuestionDraft, SubtopicCoverage } from '../../core/models/catalog-draft.models';
import { DIFFICULTIES, difficultyLabel } from '../../core/models/item.models';
import { apiErrorMessage } from '../../core/services/api-error';
import { CatalogDraftsService } from '../../core/services/catalog-drafts.service';
import { CatalogService } from '../../core/services/catalog.service';
import { ToastService } from '../../core/services/toast.service';
import { ErrorBannerComponent } from '../../shared/ui/error-banner.component';
import { QuestionImportComponent } from './question-import.component';

/** Draft catalog questions with AI, then read, correct and approve them. */
@Component({
  selector: 'app-question-drafts',
  imports: [ConfirmDialogComponent, ErrorBannerComponent, QuestionImportComponent],
  standalone: true,
  templateUrl: './question-drafts.component.html',
  styleUrl: './question-drafts.component.scss',
})
export class QuestionDraftsComponent {
  private readonly draftsService = inject(CatalogDraftsService);
  private readonly adminService = inject(AdminService);
  private readonly toastService = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly typeLabels = QUESTION_TYPE_LABELS;
  protected readonly difficulties = DIFFICULTIES;
  protected readonly difficultyLabel = difficultyLabel;
  protected readonly topics = signal<{ id: number; name: string }[] | null>(null);
  protected readonly topicId = signal<number | null>(null);
  protected readonly coverage = signal<SubtopicCoverage[]>([]);
  protected readonly drafts = signal<QuestionDraft[]>([]);
  protected readonly batch = signal(5);
  /** "2 of 5" while generating. */
  protected readonly progress = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly editing = signal<number | null>(null);
  protected readonly error = signal<string | null>(null);

  /** Drafts waiting in every topic together. */
  protected readonly waiting = signal(0);
  protected readonly confirming = signal(false);
  protected readonly empty = computed(() => this.coverage().filter((each) => each.published + each.drafts === 0));

  constructor() {
    inject(CatalogService)
      .listCatalogVisibility()
      .subscribe({
        next: (tracks) => {
          const topics = tracks.flatMap((track) => track.topics.map((topic) => ({ id: topic.id, name: `${track.name} › ${topic.name}` })));
          this.topics.set(topics);
          const first = topics.find((each) => each.name.endsWith('› Core Java')) ?? topics[0];
          if (first) {
            this.selectTopic(first.id);
          }
        },
        error: (error: unknown) => this.error.set(apiErrorMessage(error, 'Could not load the catalog.')),
      });
  }

  protected selectTopic(topicId: number): void {
    this.topicId.set(topicId);
    this.coverage.set([]);
    this.drafts.set([]);
    this.editing.set(null);
    this.refresh();
  }

  /** Subtopics without any question, one call after another so the provider's rate limit is respected. */
  protected generate(): void {
    const targets = this.empty().slice(0, this.batch());
    if (!targets.length || this.progress()) {
      return;
    }
    this.error.set(null);
    this.progress.set(`0 of ${targets.length}`);
    let done = 0;
    from(targets)
      .pipe(
        concatMap((target) => this.draftsService.generateDrafts(target.catalogSubtopicId)),
        tap(() => {
          this.progress.set(`${++done} of ${targets.length}`);
          this.refresh();
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        complete: () => this.progress.set(null),
        error: (error: unknown) => {
          this.progress.set(null);
          this.error.set(apiErrorMessage(error, 'The AI could not write the questions.'));
          this.refresh();
        },
      });
  }

  protected approve(ids: number[]): void {
    this.busy.set(true);
    this.draftsService.approveDrafts(ids).subscribe({
      next: (result) => {
        this.busy.set(false);
        this.toastService.showSuccess(`Approved ${result.approved}; added ${result.addedToMyTopics} to your topics.`);
        this.refresh();
      },
      error: (error: unknown) => this.fail(error, 'Could not approve.'),
    });
  }

  protected approveEverything(): void {
    this.confirming.set(false);
    this.busy.set(true);
    this.adminService.approveAllDrafts().subscribe({
      next: (result) => {
        this.busy.set(false);
        this.toastService.showSuccess(`Approved ${result.approved}; added ${result.addedToMyTopics} to your topics.`);
        this.refresh();
      },
      error: (error: unknown) => this.fail(error, 'Could not approve.'),
    });
  }

  protected approveAll(): void {
    this.approve(this.drafts().map((each) => each.id));
  }

  protected remove(draft: QuestionDraft): void {
    this.busy.set(true);
    this.draftsService.deleteDraft(draft.id).subscribe({
      next: () => {
        this.busy.set(false);
        this.refresh();
      },
      error: (error: unknown) => this.fail(error, 'Could not delete the draft.'),
    });
  }

  protected save(draft: QuestionDraft, form: HTMLFormElement): void {
    const values = Object.fromEntries(new FormData(form)) as unknown as DraftUpdate;
    this.busy.set(true);
    this.draftsService.updateDraft(draft.id, values).subscribe({
      next: () => {
        this.busy.set(false);
        this.editing.set(null);
        this.refresh();
      },
      error: (error: unknown) => this.fail(error, 'Could not save the draft.'),
    });
  }

  protected refresh(): void {
    const topicId = this.topicId();
    if (topicId === null) {
      return;
    }
    this.adminService.countDrafts().subscribe({ next: (count) => this.waiting.set(count?.drafts ?? 0), error: () => this.waiting.set(0) });
    this.draftsService.listCoverage(topicId).subscribe({
      next: (coverage) => this.topicId() === topicId && this.coverage.set(coverage),
      error: (error: unknown) => this.error.set(apiErrorMessage(error, 'Could not load the subtopics.')),
    });
    this.draftsService.listDrafts(topicId).subscribe({
      next: (drafts) => this.topicId() === topicId && this.drafts.set(drafts),
      error: (error: unknown) => this.error.set(apiErrorMessage(error, 'Could not load the drafts.')),
    });
  }

  private fail(error: unknown, fallback: string): void {
    this.busy.set(false);
    this.toastService.showError(apiErrorMessage(error, fallback));
  }
}
