import { AnswerCheckComponent } from '../../shared/components/answer-check/answer-check.component';
import { ReportAnswerComponent } from '../../shared/components/report-answer/report-answer.component';
import { bodyBeyondTitle } from '../../shared/question-body';
import { ChoiceListComponent } from '../../shared/components/choice-list/choice-list.component';
import { Component, computed, effect, inject, input, numberAttribute, signal, untracked } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { EMPTY, Subscription, expand, forkJoin, map, of, catchError, reduce, switchMap } from 'rxjs';
import { ItemProgressUpdate } from '../../core/models/progress.models';
import { ItemSummary, StudyItem, difficultyLabel } from '../../core/models/item.models';
import { Subtopic } from '../../core/models/subtopic.models';
import { apiErrorMessage } from '../../core/services/api-error';
import { ItemsService } from '../../core/services/items.service';
import { ProgressService } from '../../core/services/progress.service';
import { SubtopicsService } from '../../core/services/subtopics.service';
import { ToastService } from '../../core/services/toast.service';
import { RichContentComponent } from '../../shared/components/rich-content/rich-content.component';
import { ShellComponent } from '../../shared/components/shell/shell.component';
import { ExplanationPanelComponent } from '../topic-detail/explanation-panel.component';
import { DiscussionPanelComponent } from './discussion-panel.component';
import { CopyButtonComponent } from '../../shared/ui/copy-button.component';
import { ListenButtonComponent } from '../../shared/ui/listen-button.component';
import { ErrorBannerComponent } from '../../shared/ui/error-banner.component';
import { EmptyStateComponent } from '../../shared/ui/empty-state.component';

/** The largest page the items API accepts. */
const PAGE_SIZE = 100;

/**
 * One subtopic (with everything under it), one question at a time. The current question is kept in `?item=` and
 * saved as the topic's resume point. Keys: Space or Enter shows the answer, ← → move, D done, L learning, B bookmark,
 * F focus mode (Esc leaves it).
 */
@Component({
  selector: 'app-subtopic-study',
  standalone: true,
  imports: [
    AnswerCheckComponent,
    CopyButtonComponent,
    ListenButtonComponent,
    ReportAnswerComponent,
    ChoiceListComponent,
    EmptyStateComponent,
    ErrorBannerComponent,
    ShellComponent,
    RouterLink,
    RichContentComponent,
    ExplanationPanelComponent,
    DiscussionPanelComponent,
  ],
  templateUrl: './subtopic-study.component.html',
  styleUrl: './subtopic-study.component.scss',
  host: { '(document:keydown)': 'onKey($event)' },
})
export class SubtopicStudyComponent {
  private readonly itemsService = inject(ItemsService);
  private readonly subtopicsService = inject(SubtopicsService);
  private readonly progressService = inject(ProgressService);
  private readonly toastService = inject(ToastService);
  private readonly router = inject(Router);

  /** Route parameter :id (the subtopic). */
  readonly id = input.required({ transform: numberAttribute });
  /** Query parameter ?item= (the current question). */
  readonly item = input<string | undefined>(undefined);

  protected readonly difficultyLabel = difficultyLabel;
  protected readonly subtopic = signal<Subtopic | null>(null);
  protected readonly questions = signal<ItemSummary[]>([]);
  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);
  protected readonly detail = signal<StudyItem | null>(null);
  protected readonly detailError = signal<string | null>(null);
  protected readonly revealed = signal(false);
  protected readonly saving = signal(false);
  protected readonly focus = signal(false);
  /** Which chat is open: about the current question, about the whole subtopic, or none. */
  protected readonly discussing = signal<'question' | 'subtopic' | null>(null);

  private readonly currentId = signal<number | null>(null);
  protected readonly index = computed(() => this.questions().findIndex((each) => each.id === this.currentId()));
  protected readonly current = computed(() => this.questions()[this.index()] ?? null);
  /** The question's body, unless it only repeats the title. */
  protected readonly questionBody = computed(() => bodyBeyondTitle(this.detail()));
  protected readonly doneCount = computed(() => this.questions().filter((each) => each.status === 'DONE').length);

  constructor() {
    effect((onCleanup) => {
      const id = this.id();
      const request = untracked(() => this.load(id));
      onCleanup(() => request.unsubscribe());
    });
    effect((onCleanup) => {
      const itemId = this.currentId();
      if (itemId === null) {
        return;
      }
      const request = untracked(() => this.loadDetail(itemId));
      onCleanup(() => request.unsubscribe());
    });
  }

  protected goTo(index: number): void {
    const question = this.questions()[index];
    if (!question) {
      return;
    }
    this.currentId.set(question.id);
    this.router.navigate([], { queryParams: { item: question.id }, replaceUrl: true });
  }

  protected mark(status: 'DONE' | 'LEARNING'): void {
    const question = this.current();
    if (question) {
      this.save(question.id, { status: question.status === status ? 'NOT_STARTED' : status });
    }
  }

  protected toggleBookmark(): void {
    const question = this.current();
    if (question) {
      this.save(question.id, { bookmarked: !question.bookmarked });
    }
  }

  protected retryDetail(): void {
    const itemId = this.currentId();
    if (itemId !== null) {
      this.loadDetail(itemId);
    }
  }

  protected toggleDiscussion(about: 'question' | 'subtopic'): void {
    this.discussing.update((open) => (open === about ? null : about));
  }

  /** Shows the notes just added, without hiding the answer. */
  protected reloadNotes(): void {
    const itemId = this.currentId();
    if (itemId !== null) {
      this.itemsService.getItem(itemId).subscribe({
        next: (detail) => {
          if (this.currentId() === detail.id) {
            this.detail.set(detail);
          }
        },
        error: () => undefined,
      });
    }
  }

  protected onKey(event: KeyboardEvent): void {
    const target = event.target as HTMLElement;
    if (event.metaKey || event.ctrlKey || event.altKey || target.closest('input, textarea, select, [contenteditable]')) {
      return;
    }
    // Space and Enter on a focused button or link must keep pressing it.
    if ((event.key === ' ' || event.key === 'Enter') && !target.closest('button, a, summary')) {
      event.preventDefault();
      this.revealed.set(true);
      return;
    }
    const actions: Record<string, () => void> = {
      ArrowLeft: () => this.goTo(this.index() - 1),
      ArrowRight: () => this.goTo(this.index() + 1),
      d: () => this.mark('DONE'),
      l: () => this.mark('LEARNING'),
      b: () => this.toggleBookmark(),
      f: () => this.focus.update((on) => !on),
      Escape: () => this.focus.set(false),
    };
    actions[event.key]?.();
  }

  private save(itemId: number, update: ItemProgressUpdate): void {
    if (this.saving()) {
      return;
    }
    this.saving.set(true);
    this.progressService.updateItemProgress(itemId, update).subscribe({
      next: (progress) => {
        this.saving.set(false);
        this.questions.update((questions) =>
          questions.map((each) => (each.id === itemId ? { ...each, status: progress.status, bookmarked: progress.bookmarked } : each)),
        );
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.toastService.showError(apiErrorMessage(error, 'Could not save your progress.'));
      },
    });
  }

  private load(subtopicId: number): Subscription {
    this.loading.set(true);
    this.loadError.set(null);
    this.subtopic.set(null);
    this.questions.set([]);
    this.currentId.set(null);
    const page = (number: number) => this.itemsService.listSubtopicItems(subtopicId, { page: number, size: PAGE_SIZE }, true);
    const allQuestions = page(0).pipe(
      expand((result) => (result.page + 1 < result.totalPages ? page(result.page + 1) : EMPTY)),
      reduce((all, result) => [...all, ...result.items], [] as ItemSummary[]),
    );
    return forkJoin([this.subtopicsService.getSubtopic(subtopicId), allQuestions])
      .pipe(
        // A missing resume point only means starting at the first question.
        switchMap(([subtopic, questions]) =>
          this.progressService.getResumePoint(subtopic.topicId).pipe(
            catchError(() => of(null)),
            map((resume) => ({ subtopic, questions, resumeItemId: resume?.itemId })),
          ),
        ),
      )
      .subscribe({
        next: ({ subtopic, questions, resumeItemId }) => {
          this.subtopic.set(subtopic);
          this.questions.set(questions);
          this.loading.set(false);
          const wanted = [Number(untracked(this.item)), resumeItemId].find((id) => questions.some((each) => each.id === id));
          this.goTo(
            Math.max(
              0,
              questions.findIndex((each) => each.id === wanted),
            ),
          );
        },
        error: (error: unknown) => {
          this.loading.set(false);
          this.loadError.set(apiErrorMessage(error, 'Could not load this subtopic.'));
        },
      });
  }

  private loadDetail(itemId: number): Subscription {
    this.detail.set(null);
    this.detailError.set(null);
    this.revealed.set(false);
    const subtopic = this.subtopic();
    const question = this.current();
    if (subtopic && question) {
      // Best effort: a failed save only means "Continue" points at the previous place.
      this.progressService.saveResumePoint(subtopic.topicId, question.subtopicId, itemId).subscribe({ error: () => undefined });
    }
    return this.itemsService.getItem(itemId).subscribe({
      next: (detail) => this.detail.set(detail),
      error: (error: unknown) => this.detailError.set(apiErrorMessage(error, 'Could not load the question.')),
    });
  }
}
