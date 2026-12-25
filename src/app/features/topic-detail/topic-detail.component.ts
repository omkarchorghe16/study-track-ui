import { ChoiceListComponent } from '../../shared/components/choice-list/choice-list.component';
import { Component, DestroyRef, computed, effect, inject, input, numberAttribute, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import {
  DIFFICULTIES,
  Difficulty,
  ITEM_STATUSES,
  ItemPage,
  ItemStatus,
  ItemSummary,
  StudyItem,
  difficultyLabel,
  itemStatusLabel,
  itemTypeLabel,
} from '../../core/models/item.models';
import { ExplanationContent } from '../../core/models/explanation.models';
import { ImportJob } from '../../core/models/import.models';
import { Topic } from '../../core/models/topic.models';
import { SubtopicNode, findSubtopicNode } from '../../core/models/subtopic.models';
import { apiErrorMessage } from '../../core/services/api-error';
import { AdminAccessService } from '../../core/services/admin-access.service';
import { LayoutPreferencesService } from '../../core/services/layout-preferences.service';
import { ItemsService } from '../../core/services/items.service';
import { ProgressService } from '../../core/services/progress.service';
import { SpeechService } from '../../core/services/speech.service';
import { TopicsService } from '../../core/services/topics.service';
import { SubtopicsService } from '../../core/services/subtopics.service';
import { ToastService } from '../../core/services/toast.service';
import { explanationToSpeakableText, htmlToSpeakableText } from '../../shared/util/speech-text';
import { ConfirmDialogComponent } from '../../shared/components/confirm-dialog/confirm-dialog.component';
import { ProgressBarComponent } from '../../shared/components/progress-bar/progress-bar.component';
import { RichContentComponent } from '../../shared/components/rich-content/rich-content.component';
import { ShellComponent } from '../../shared/components/shell/shell.component';
import { SubtopicTreeComponent } from '../../shared/components/subtopic-tree/subtopic-tree.component';
import { ExplanationPanelComponent } from './explanation-panel.component';
import { QuestionsCsvDialogComponent } from './questions-csv-dialog.component';
import { ErrorBannerComponent } from '../../shared/ui/error-banner.component';

const PAGE_SIZE = 20;
/** Long enough to see that the pick was right before the next question shows. */
const NEXT_AFTER_CORRECT_MS = 900;

/**
 * Two-pane topic page: subtopic tree on the left, one question of the selected subtopic on the right, with numbered
 * buttons to move between them. With no subtopic selected it goes through every question of the topic. Ticking a
 * question, or answering it right, moves to the next one; questions can be deleted here by an admin.
 *
 * The selected subtopic is kept in the URL (`?subtopic=`), so back navigation returns to it, and is saved as
 * the topic's resume point. Completion follows the ticked and answered questions.
 */
@Component({
  selector: 'app-topic-detail',
  standalone: true,
  imports: [
    ChoiceListComponent,
    ErrorBannerComponent,
    ShellComponent,
    RouterLink,
    FormsModule,
    SubtopicTreeComponent,
    ConfirmDialogComponent,
    ProgressBarComponent,
    RichContentComponent,
    QuestionsCsvDialogComponent,
    ExplanationPanelComponent,
  ],
  templateUrl: './topic-detail.component.html',
  styleUrl: './topic-detail.component.scss',
})
export class TopicDetailComponent {
  protected readonly access = inject(AdminAccessService);
  protected readonly layout = inject(LayoutPreferencesService);
  private readonly topicsService = inject(TopicsService);
  private readonly subtopicsService = inject(SubtopicsService);
  private readonly toastService = inject(ToastService);
  private readonly itemsService = inject(ItemsService);
  private readonly progressService = inject(ProgressService);
  private readonly router = inject(Router);
  protected readonly speechService = inject(SpeechService);

  /** Route parameter :id. */
  readonly id = input.required({ transform: numberAttribute });
  /** Query parameter ?subtopic= (selected subtopic id). */
  readonly subtopic = input<number | undefined, unknown>(undefined, {
    transform: (value: unknown) => (value === undefined || value === null || value === '' ? undefined : Number(value)),
  });

  protected readonly difficulties = DIFFICULTIES;
  protected readonly statuses = ITEM_STATUSES;
  protected readonly itemStatusLabel = itemStatusLabel;
  protected readonly difficultyLabel = difficultyLabel;
  protected readonly itemTypeLabel = itemTypeLabel;

  protected readonly topic = signal<Topic | null>(null);
  protected readonly tree = signal<SubtopicNode[]>([]);
  protected readonly loadError = signal<string | null>(null);
  protected readonly loadingTree = signal(true);

  protected readonly selectedSubtopic = computed(() => {
    const subtopicId = this.subtopic();
    return subtopicId === undefined ? null : findSubtopicNode(this.tree(), subtopicId);
  });

  protected readonly items = signal<ItemPage | null>(null);
  protected readonly itemsLoading = signal(false);
  protected readonly itemsError = signal<string | null>(null);
  protected statusFilter: ItemStatus | null = null;
  protected difficultyFilter: Difficulty | null = null;
  protected tagFilter = '';
  /** Multiple choice questions and written ones are studied separately; written ones first. */
  protected readonly multipleChoice = signal(false);
  protected readonly page = signal(0);
  /** Ignores answers of item requests that a later request replaced (subtopic switched mid-load). */
  private itemsRequestId = 0;
  /** The question to carry on with, marked in the list. */
  protected readonly nextItemId = signal<number | null>(null);

  /** "Parent › Child" path of every subtopic, for the subtopic label in the all-items list. */

  protected readonly expandedItemId = signal<number | null>(null);
  /** The question whose AI answer is shown. */
  protected readonly aiItemId = signal<number | null>(null);
  protected readonly itemDetails = signal<ReadonlyMap<number, StudyItem>>(new Map());
  protected readonly detailError = signal<string | null>(null);

  protected readonly deletingItem = signal<ItemSummary | null>(null);
  /** Items whose completed checkbox is being saved. */
  protected readonly savingCompletion = signal<ReadonlySet<number>>(new Set());

  /** Position, within the loaded page, of the one question on screen. */
  protected readonly index = signal(0);
  protected readonly current = computed(() => {
    const items = this.items()?.items ?? [];
    return items[Math.min(this.index(), items.length - 1)] ?? null;
  });
  /** A list of one, so each question gets its own fresh elements. */
  protected readonly shown = computed(() => {
    const item = this.current();
    return item ? [item] : [];
  });
  /** The numbered buttons: where each question of this page stands among all of them. */
  protected readonly steps = computed(() => {
    const page = this.items();
    return (page?.items ?? []).map((item, index) => ({ item, index, number: (page?.page ?? 0) * PAGE_SIZE + index + 1 }));
  });
  private advanceTimer?: ReturnType<typeof setTimeout>;

  /** Explanations of the opened questions, so the listen button can read them after the answer. */
  private readonly explanationContents = new Map<number, ExplanationContent>();
  protected readonly csvDialogOpen = signal(false);
  protected readonly deleteBusy = signal(false);
  protected readonly deleteError = signal<string | null>(null);

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.speechService.stop();
      clearTimeout(this.advanceTimer);
    });
    effect(() => {
      const topicId = this.id();
      untracked(() => this.loadTopic(topicId));
    });
    // By the id in the URL, so that reloading the tree does not throw the user back to another page.
    effect(() => {
      const topicId = this.id();
      const subtopicId = this.subtopic() ?? null;
      untracked(() => this.openWhereLeftOff(topicId, subtopicId));
    });
  }

  protected selectSubtopic(subtopicId: number): void {
    this.router.navigate([], { queryParams: { subtopic: subtopicId }, replaceUrl: true });
    // Best effort: a failed save only means "Continue" points at the previous place.
    this.progressService.saveResumePoint(this.id(), subtopicId, null).subscribe({ error: () => undefined });
  }

  protected applyFilters(): void {
    this.closeQuestion();
    this.index.set(0);
    this.page.set(0);
    this.loadItems(this.subtopic() ?? null);
  }

  protected showKind(multipleChoice: boolean): void {
    if (this.multipleChoice() === multipleChoice) {
      return;
    }
    this.speechService.stop();
    this.multipleChoice.set(multipleChoice);
    this.openWhereLeftOff(this.id(), this.subtopic() ?? null);
  }

  protected clearFilters(): void {
    this.statusFilter = null;
    this.difficultyFilter = null;
    this.tagFilter = '';
    this.applyFilters();
  }

  protected goTo(index: number): void {
    this.closeQuestion();
    this.index.set(index);
    this.openChoices();
  }

  protected previous(): void {
    const page = this.items();
    if (this.index() > 0) {
      this.goTo(this.index() - 1);
    } else if (page && page.page > 0) {
      this.goToPage(page.page - 1, PAGE_SIZE - 1);
    }
  }

  protected next(): void {
    const page = this.items();
    if (page && this.index() < page.items.length - 1) {
      this.goTo(this.index() + 1);
    } else if (page && page.page < page.totalPages - 1) {
      this.goToPage(page.page + 1, 0);
    }
  }

  protected isFirst(): boolean {
    return this.index() === 0 && (this.items()?.page ?? 0) === 0;
  }

  protected isLast(): boolean {
    const page = this.items();
    return !page || (this.index() >= page.items.length - 1 && page.page >= page.totalPages - 1);
  }

  private goToPage(page: number, index: number): void {
    this.closeQuestion();
    this.page.set(page);
    this.index.set(index);
    this.loadItems(this.subtopic() ?? null);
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

  protected showAllItems(): void {
    this.router.navigate([], { queryParams: { subtopic: null }, replaceUrl: true });
  }

  // ---- Question and answer in place ----

  /** Shows the page holding the first question not yet answered, and marks it. */
  private openWhereLeftOff(topicId: number, subtopicId: number | null): void {
    this.nextItemId.set(null);
    this.closeQuestion();
    this.index.set(0);
    this.page.set(0);
    const requestId = ++this.itemsRequestId;
    this.itemsLoading.set(true);
    const open = (position: number) => {
      if (requestId !== this.itemsRequestId) {
        return;
      }
      this.page.set(Math.floor(position / PAGE_SIZE));
      this.index.set(position % PAGE_SIZE);
      this.loadItems(subtopicId);
    };
    this.progressService.findNextItem(topicId, subtopicId, this.multipleChoice()).subscribe({
      next: (next) => {
        this.nextItemId.set(next.itemId);
        open(next.position ?? 0);
      },
      // Not knowing where to carry on only means starting at the top.
      error: () => open(0),
    });
  }

  protected isAnswered(item: ItemSummary): boolean {
    return item.lastAnswerCorrect === true || item.lastAnswerCorrect === false;
  }

  protected submitAnswer(item: ItemSummary, answer: { correct?: boolean; chosenOption?: number }): void {
    this.savingCompletion.update((ids) => new Set(ids).add(item.id));
    const finish = () =>
      this.savingCompletion.update((ids) => {
        const next = new Set(ids);
        next.delete(item.id);
        return next;
      });
    this.progressService.submitAnswer(item.id, answer).subscribe({
      next: ({ correct, status }) => {
        finish();
        this.items.update(
          (page) =>
            page && {
              ...page,
              items: page.items.map((each) => (each.id === item.id ? { ...each, status, lastAnswerCorrect: correct } : each)),
            },
        );
        if (this.nextItemId() === item.id) {
          this.nextItemId.set(null);
        }
        this.loadTopic(this.id());
        if (correct) {
          this.advanceTimer = setTimeout(() => this.moveOn(item.id), NEXT_AFTER_CORRECT_MS);
        }
      },
      error: (error: unknown) => {
        finish();
        this.toastService.showError(apiErrorMessage(error, 'Could not save your answer.'));
      },
    });
  }

  protected toggleReadQuestion(item: ItemSummary): void {
    const key = `question-${item.id}`;
    if (this.speechService.speakingKey() === key) {
      this.speechService.stop();
    } else {
      this.speechService.speakText(key, item.title);
    }
  }

  /** Opens the answer with the AI's detailed one under it; pressed again it closes, so it can be retried. */
  protected toggleAi(item: ItemSummary): void {
    if (this.aiItemId() === item.id) {
      this.aiItemId.set(null);
      return;
    }
    if (this.expandedItemId() !== item.id) {
      this.toggleItem(item);
    }
    this.aiItemId.set(item.id);
  }

  protected toggleItem(item: ItemSummary): void {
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

  /** Remembers the explanation shown under an answer, so listening reads it too. */
  protected onExplanationLoaded(itemId: number, content: ExplanationContent | null): void {
    if (content) {
      this.explanationContents.set(itemId, content);
    } else {
      this.explanationContents.delete(itemId);
    }
  }

  /** Starts reading the answer and then its detailed explanation aloud, or stops when this answer is being read. */
  protected toggleListen(item: StudyItem): void {
    const key = `answer-${item.id}`;
    if (this.speechService.speakingKey() === key) {
      this.speechService.stop();
      return;
    }
    const explanation = this.explanationContents.get(item.id);
    const parts = [htmlToSpeakableText(item.answerHtml)];
    if (explanation) {
      parts.push('Detailed explanation.', explanationToSpeakableText(explanation));
    }
    this.speechService.speakText(key, parts.filter((part) => part.length > 0).join(' '));
  }

  /** Ticked: the user went through the question, saved as DONE; unticked: back to NOT_STARTED. Either way, on to the next. */
  protected setCompleted(item: ItemSummary, completed: boolean): void {
    if (this.savingCompletion().has(item.id)) {
      return;
    }
    const status: ItemStatus = completed ? 'DONE' : 'NOT_STARTED';
    this.savingCompletion.update((ids) => new Set(ids).add(item.id));
    const finish = () =>
      this.savingCompletion.update((ids) => {
        const next = new Set(ids);
        next.delete(item.id);
        return next;
      });
    this.progressService.updateItemProgress(item.id, { status }).subscribe({
      next: (progress) => {
        finish();
        this.items.update(
          (page) =>
            page && {
              ...page,
              items: page.items.map((each) => (each.id === item.id ? { ...each, status: progress.status } : each)),
            },
        );
        // Progress bars and "% done" of the topic and its subtopics follow the change.
        this.loadTopic(this.id());
        this.moveOn(item.id);
      },
      error: (error: unknown) => {
        finish();
        this.toastService.showError(apiErrorMessage(error, 'Could not save the completed mark.'));
      },
    });
  }

  // ---- Deleting items ----

  protected askDeleteItem(item: ItemSummary): void {
    this.deleteError.set(null);
    this.deletingItem.set(item);
  }

  protected confirmDeleteItem(): void {
    const item = this.deletingItem();
    if (!item) {
      return;
    }
    this.deleteBusy.set(true);
    this.itemsService.deleteItem(item.id).subscribe({
      next: () => {
        this.deleteBusy.set(false);
        this.deletingItem.set(null);
        if (this.expandedItemId() === item.id) {
          this.expandedItemId.set(null);
        }
        this.toastService.showSuccess(`“${item.title}” deleted.`);
        this.loadTopic(this.id());
        this.loadItems(this.subtopic() ?? null);
      },
      error: (error: unknown) => {
        this.deleteBusy.set(false);
        this.deleteError.set(apiErrorMessage(error, 'Could not delete the item.'));
      },
    });
  }

  // ---- Imported questions ----

  protected onQuestionsImported(job: ImportJob): void {
    if (job.status === 'COMPLETED') {
      this.toastService.showSuccess(`${job.candidates.approved} questions imported.`);
    } else {
      this.toastService.showError('The CSV import did not finish.');
    }
    this.refreshAfterNewQuestions();
  }

  private refreshAfterNewQuestions(): void {
    this.reloadTree();
    this.loadTopic(this.id(), false);
    this.loadItems(this.subtopic() ?? null);
  }

  // ---- Loading ----

  private loadTopic(topicId: number, withTree = true): void {
    this.loadError.set(null);
    this.topicsService.getTopic(topicId).subscribe({
      next: (topic) => this.topic.set(topic),
      error: (error: unknown) => this.loadError.set(apiErrorMessage(error, 'Could not load this topic.')),
    });
    if (withTree) {
      this.reloadTree();
    }
  }

  private reloadTree(afterLoad?: () => void): void {
    this.loadingTree.set(true);
    this.subtopicsService.listSubtopicTree(this.id()).subscribe({
      next: (tree) => {
        this.tree.set(tree);
        this.loadingTree.set(false);
        afterLoad?.();
      },
      error: (error: unknown) => {
        this.loadingTree.set(false);
        this.loadError.set(apiErrorMessage(error, 'Could not load the subtopics.'));
      },
    });
  }

  /** The selected subtopic's items, or every item of the topic when no subtopic is selected. */
  private loadItems(subtopicId: number | null): void {
    this.itemsError.set(null);
    this.itemsLoading.set(true);
    const filters = {
      status: this.statusFilter,
      difficulty: this.difficultyFilter,
      tag: this.tagFilter,
      multipleChoice: this.multipleChoice(),
      page: this.page(),
      size: PAGE_SIZE,
    };
    const request =
      subtopicId !== null
        ? this.itemsService.listSubtopicItems(subtopicId, filters, true)
        : this.itemsService.listTopicItems(this.id(), filters);
    const requestId = ++this.itemsRequestId;
    request.subscribe({
      next: (page) => {
        if (requestId !== this.itemsRequestId) {
          return;
        }
        this.items.set(page);
        this.itemsLoading.set(false);
        this.openChoices();
      },
      error: (error: unknown) => {
        if (requestId !== this.itemsRequestId) {
          return;
        }
        this.itemsLoading.set(false);
        this.itemsError.set(apiErrorMessage(error, 'Could not load the items.'));
      },
    });
  }
}
