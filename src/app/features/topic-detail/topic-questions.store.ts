import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { Subject, Subscription } from 'rxjs';
import { Difficulty, ItemPage, ItemStatus, ItemSummary, StudyItem } from '../../core/models/item.models';
import { apiErrorMessage } from '../../core/services/api-error';
import { ItemsService } from '../../core/services/items.service';
import { ProgressService } from '../../core/services/progress.service';
import { SpeechService } from '../../core/services/speech.service';
import { ToastService } from '../../core/services/toast.service';

const PAGE_SIZE = 20;
/** Long enough to see that the pick was right before the next question shows. */
const NEXT_AFTER_CORRECT_MS = 900;

/**
 * The questions of one topic page: which are listed, which one is on screen and open, and what the user made of it.
 * Provided by `TopicDetailComponent`, so it lives as long as the page.
 */
@Injectable()
export class TopicQuestionsStore {
  private readonly itemsService = inject(ItemsService);
  private readonly progressService = inject(ProgressService);
  private readonly speechService = inject(SpeechService);
  private readonly toastService = inject(ToastService);

  /** Emits when an answer or a tick was saved, so the page can bring its progress up to date. */
  readonly progressSaved = new Subject<void>();

  // ---- Which questions ----

  private readonly topicId = signal(0);
  /** Null for every question of the topic. */
  private readonly subtopicId = signal<number | null>(null);
  readonly statusFilter = signal<ItemStatus | null>(null);
  readonly difficultyFilter = signal<Difficulty | null>(null);
  /** Words looked for in the questions and the names of the subtopics. */
  readonly search = signal('');
  /** The subtopics with a question the search finds; null without a search, or when they could not be read. */
  readonly matchingSubtopicIds = signal<ReadonlySet<number> | null>(null);
  private matchesRequest?: Subscription;
  readonly filtered = computed(() => !!(this.statusFilter() || this.difficultyFilter() || this.search().trim()));
  /** Multiple choice questions and written ones are studied separately; written ones first. */
  readonly multipleChoice = signal(false);

  readonly items = signal<ItemPage | null>(null);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  private readonly page = signal(0);
  /** Ignores answers of item requests that a later request replaced (subtopic switched mid-load). */
  private requestId = 0;

  // ---- The one on screen ----

  /** Position, within the loaded page, of the one question on screen. */
  private readonly index = signal(0);
  readonly current = computed(() => {
    const items = this.items()?.items ?? [];
    return items[Math.min(this.index(), items.length - 1)] ?? null;
  });
  /** The numbered buttons: where each question of this page stands among all of them. */
  readonly steps = computed(() => {
    const page = this.items();
    return (page?.items ?? []).map((item, index) => ({ item, index, number: (page?.page ?? 0) * PAGE_SIZE + index + 1 }));
  });
  readonly isFirst = computed(() => this.index() === 0 && (this.items()?.page ?? 0) === 0);
  readonly isLast = computed(() => {
    const page = this.items();
    return !page || (this.index() >= page.items.length - 1 && page.page >= page.totalPages - 1);
  });

  readonly expandedItemId = signal<number | null>(null);
  /** The question whose AI answer is shown. */
  readonly aiItemId = signal<number | null>(null);
  readonly itemDetails = signal<ReadonlyMap<number, StudyItem>>(new Map());
  readonly detailError = signal<string | null>(null);
  /** Questions whose answer or tick is being saved. */
  readonly saving = signal<ReadonlySet<number>>(new Set());
  private advanceTimer?: ReturnType<typeof setTimeout>;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.speechService.stop();
      clearTimeout(this.advanceTimer);
      this.matchesRequest?.unsubscribe();
    });
  }

  /** Shows the first question not yet answered; with filters or a search, the first one they find. */
  open(topicId: number, subtopicId: number | null): void {
    if (topicId !== this.topicId()) {
      this.search.set('');
    }
    this.topicId.set(topicId);
    this.subtopicId.set(subtopicId);
    this.loadMatches();
    this.closeQuestion();
    this.index.set(0);
    this.page.set(0);
    const requestId = ++this.requestId;
    this.loading.set(true);
    const openAt = (position: number) => {
      if (requestId !== this.requestId) {
        return;
      }
      this.page.set(Math.floor(position / PAGE_SIZE));
      this.index.set(position % PAGE_SIZE);
      this.load();
    };
    if (this.filtered()) {
      openAt(0);
      return;
    }
    this.progressService.findNextItem(topicId, subtopicId, this.multipleChoice()).subscribe({
      next: (next) => openAt(next.position ?? 0),
      // Not knowing where to carry on only means starting at the top.
      error: () => openAt(0),
    });
  }

  applyFilters(): void {
    this.loadMatches();
    this.goToPage(0, 0);
  }

  clearFilters(): void {
    this.statusFilter.set(null);
    this.difficultyFilter.set(null);
    this.search.set('');
    this.applyFilters();
  }

  showKind(multipleChoice: boolean): void {
    if (this.multipleChoice() !== multipleChoice) {
      this.multipleChoice.set(multipleChoice);
      this.open(this.topicId(), this.subtopicId());
    }
  }

  /** The questions again, after one was deleted. */
  reload(): void {
    this.load();
  }

  // ---- Moving ----

  goTo(index: number): void {
    this.closeQuestion();
    this.index.set(index);
    this.openChoices();
  }

  previous(): void {
    const page = this.items();
    if (this.index() > 0) {
      this.goTo(this.index() - 1);
    } else if (page && page.page > 0) {
      this.goToPage(page.page - 1, PAGE_SIZE - 1);
    }
  }

  next(): void {
    const page = this.items();
    if (page && this.index() < page.items.length - 1) {
      this.goTo(this.index() + 1);
    } else if (page && page.page < page.totalPages - 1) {
      this.goToPage(page.page + 1, 0);
    }
  }

  private goToPage(page: number, index: number): void {
    this.closeQuestion();
    this.page.set(page);
    this.index.set(index);
    this.load();
  }

  /** On from a question just ticked or answered right, unless the user already moved. */
  private moveOn(itemId: number): void {
    if (this.current()?.id !== itemId) {
      return;
    }
    if (this.isLast()) {
      this.toastService.showSuccess('That was the last question.');
    } else {
      this.next();
    }
  }

  // ---- Opening ----

  toggleItem(item: ItemSummary): void {
    this.aiItemId.set(null);
    this.speechService.stop();
    if (this.expandedItemId() === item.id) {
      this.expandedItemId.set(null);
      return;
    }
    this.expandedItemId.set(item.id);
    this.detailError.set(null);
    if (this.itemDetails().has(item.id)) {
      return;
    }
    this.itemsService.getItem(item.id).subscribe({
      next: (detail) => this.itemDetails.update((details) => new Map(details).set(detail.id, detail)),
      error: (error: unknown) => this.detailError.set(apiErrorMessage(error, 'Could not load the answer.')),
    });
  }

  /** Opens the answer with the AI's detailed one under it; pressed again it closes, so it can be retried. */
  toggleAi(item: ItemSummary): void {
    if (this.aiItemId() === item.id) {
      this.aiItemId.set(null);
      return;
    }
    if (this.expandedItemId() !== item.id) {
      this.toggleItem(item);
    }
    this.aiItemId.set(item.id);
  }

  private closeQuestion(): void {
    clearTimeout(this.advanceTimer);
    this.speechService.stop();
    this.expandedItemId.set(null);
    this.aiItemId.set(null);
  }

  /** A multiple choice question is answered on its options, so they show at once. A written one stays closed. */
  private openChoices(): void {
    const item = this.current();
    if (item && this.multipleChoice() && this.expandedItemId() !== item.id) {
      this.toggleItem(item);
    }
  }

  // ---- What the user made of it ----

  submitAnswer(item: ItemSummary, answer: { correct?: boolean; chosenOption?: number }): void {
    this.setSaving(item.id, true);
    this.progressService.submitAnswer(item.id, answer).subscribe({
      next: ({ correct, status }) => {
        this.setSaving(item.id, false);
        this.patchItem(item.id, { status, lastAnswerCorrect: correct });
        this.progressSaved.next();
        if (correct) {
          this.advanceTimer = setTimeout(() => this.moveOn(item.id), NEXT_AFTER_CORRECT_MS);
        }
      },
      error: (error: unknown) => this.failSaving(item.id, error, 'Could not save your answer.'),
    });
  }

  /** Ticked: the user went through the question, saved as DONE; unticked: back to NOT_STARTED. Either way, on to the next. */
  setCompleted(item: ItemSummary, completed: boolean): void {
    if (this.saving().has(item.id)) {
      return;
    }
    this.setSaving(item.id, true);
    this.progressService.updateItemProgress(item.id, { status: completed ? 'DONE' : 'NOT_STARTED' }).subscribe({
      next: ({ status }) => {
        this.setSaving(item.id, false);
        this.patchItem(item.id, { status });
        this.progressSaved.next();
        this.moveOn(item.id);
      },
      error: (error: unknown) => this.failSaving(item.id, error, 'Could not save the completed mark.'),
    });
  }

  private failSaving(itemId: number, error: unknown, fallback: string): void {
    this.setSaving(itemId, false);
    this.toastService.showError(apiErrorMessage(error, fallback));
  }

  private setSaving(itemId: number, saving: boolean): void {
    this.saving.update((ids) => {
      const next = new Set(ids);
      if (saving) {
        next.add(itemId);
      } else {
        next.delete(itemId);
      }
      return next;
    });
  }

  private patchItem(itemId: number, changes: Partial<ItemSummary>): void {
    this.items.update(
      (page) => page && { ...page, items: page.items.map((each) => (each.id === itemId ? { ...each, ...changes } : each)) },
    );
  }

  // ---- Loading ----

  private loadMatches(): void {
    this.matchesRequest?.unsubscribe();
    if (!this.search().trim()) {
      this.matchingSubtopicIds.set(null);
      return;
    }
    const filters = {
      search: this.search(),
      status: this.statusFilter(),
      difficulty: this.difficultyFilter(),
      multipleChoice: this.multipleChoice(),
    };
    this.matchesRequest = this.itemsService.findMatchingSubtopicIds(this.topicId(), filters).subscribe({
      next: (ids) => this.matchingSubtopicIds.set(new Set(ids)),
      // The questions are still found; the menu then stays whole.
      error: () => this.matchingSubtopicIds.set(null),
    });
  }

  /** The chosen subtopic's items, or every item of the topic without one. */
  private load(): void {
    this.error.set(null);
    this.loading.set(true);
    const subtopicId = this.subtopicId();
    const filters = {
      status: this.statusFilter(),
      difficulty: this.difficultyFilter(),
      search: this.search(),
      multipleChoice: this.multipleChoice(),
      page: this.page(),
      size: PAGE_SIZE,
    };
    const request =
      subtopicId !== null
        ? this.itemsService.listSubtopicItems(subtopicId, filters, true)
        : this.itemsService.listTopicItems(this.topicId(), filters);
    const requestId = ++this.requestId;
    request.subscribe({
      next: (page) => {
        if (requestId === this.requestId) {
          this.items.set(page);
          this.loading.set(false);
          this.openChoices();
        }
      },
      error: (error: unknown) => {
        if (requestId === this.requestId) {
          this.loading.set(false);
          this.error.set(apiErrorMessage(error, 'Could not load the items.'));
        }
      },
    });
  }
}
