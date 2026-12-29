import { Component, computed, effect, inject, input, numberAttribute, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Subject, debounceTime } from 'rxjs';
import { DIFFICULTIES, ITEM_STATUSES, ItemSummary } from '../../core/models/item.models';
import { SubtopicNode, findSubtopicNode, flattenSubtopics } from '../../core/models/subtopic.models';
import { Topic } from '../../core/models/topic.models';
import { apiErrorMessage } from '../../core/services/api-error';
import { ItemsService } from '../../core/services/items.service';
import { LayoutPreferencesService } from '../../core/services/layout-preferences.service';
import { ProgressService } from '../../core/services/progress.service';
import { SubtopicsService } from '../../core/services/subtopics.service';
import { ToastService } from '../../core/services/toast.service';
import { TopicsService } from '../../core/services/topics.service';
import { ConfirmDialogComponent } from '../../shared/components/confirm-dialog/confirm-dialog.component';
import { ProgressBarComponent } from '../../shared/components/progress-bar/progress-bar.component';
import { ShellComponent } from '../../shared/components/shell/shell.component';
import { SubtopicTreeComponent } from '../../shared/components/subtopic-tree/subtopic-tree.component';
import { ErrorBannerComponent } from '../../shared/ui/error-banner.component';
import { matchesWords } from '../../shared/util/matches-words';
import { YoutubeLinkComponent } from '../../shared/ui/youtube-link.component';
import { LessonPanelComponent } from './lesson-panel.component';
import { TopicQuestionComponent } from './topic-question.component';
import { TopicQuestionsStore } from './topic-questions.store';

const TYPING_DELAY_MS = 300;

/**
 * Two-pane topic page: subtopic tree on the left, one question of the selected subtopic on the right, with numbered
 * buttons to move between them (`TopicQuestionsStore`). With no subtopic selected it goes through every question of the
 * topic. Ticking a question, or answering it right, moves to the next one; questions can be deleted here by an admin.
 *
 * The right side has two views, kept in the URL: what to read about the topic or subtopic (`LessonPanelComponent`, shown
 * first) and its questions (`?view=questions`).
 *
 * The search box narrows both the tree and the questions to what has every word typed.
 *
 * The selected subtopic is kept in the URL (`?subtopic=`), so back navigation returns to it, and is saved as
 * the topic's resume point. Completion follows the ticked and answered questions.
 */
@Component({
  selector: 'app-topic-detail',
  standalone: true,
  imports: [
    ErrorBannerComponent,
    ShellComponent,
    RouterLink,
    FormsModule,
    SubtopicTreeComponent,
    ConfirmDialogComponent,
    ProgressBarComponent,
    LessonPanelComponent,
    TopicQuestionComponent,
    YoutubeLinkComponent,
  ],
  providers: [TopicQuestionsStore],
  templateUrl: './topic-detail.component.html',
  styleUrl: './topic-detail.component.scss',
})
export class TopicDetailComponent {
  protected readonly store = inject(TopicQuestionsStore);
  protected readonly layout = inject(LayoutPreferencesService);
  private readonly topicsService = inject(TopicsService);
  private readonly subtopicsService = inject(SubtopicsService);
  private readonly itemsService = inject(ItemsService);
  private readonly progressService = inject(ProgressService);
  private readonly toastService = inject(ToastService);
  private readonly router = inject(Router);

  /** Route parameter :id. */
  readonly id = input.required({ transform: numberAttribute });
  /** Query parameter ?subtopic= (selected subtopic id). */
  readonly subtopic = input<number | undefined, unknown>(undefined, {
    transform: (value: unknown) => (value === undefined || value === null || value === '' ? undefined : Number(value)),
  });

  /** Query parameter ?view=: the questions, or else what to read before them. */
  readonly view = input<'subtopics' | 'questions', unknown>('subtopics', {
    transform: (value: unknown) => (value === 'questions' ? 'questions' : 'subtopics'),
  });

  protected readonly difficulties = DIFFICULTIES;
  protected readonly statuses = ITEM_STATUSES;

  protected readonly topic = signal<Topic | null>(null);
  protected readonly tree = signal<SubtopicNode[]>([]);
  protected readonly loadError = signal<string | null>(null);
  protected readonly loadingTree = signal(true);

  /** The tree, or with a search only the subtopics it finds, by name or by their questions, with those above them. */
  protected readonly shownTree = computed(() => {
    const matching = this.store.matchingSubtopicIds();
    return matching ? keepMatching(this.tree(), this.store.search(), matching) : this.tree();
  });
  protected readonly typed$ = new Subject<string>();

  protected readonly selectedSubtopic = computed(() => {
    const subtopicId = this.subtopic();
    return subtopicId === undefined ? null : findSubtopicNode(this.tree(), subtopicId);
  });
  /** The subtopic named on the right: the picked one, or else, among the questions, that of the question on screen. */
  protected readonly currentSubtopic = computed(() => {
    const onScreen = this.view() === 'questions' ? this.store.current()?.subtopicId : undefined;
    return this.selectedSubtopic() ?? (onScreen === undefined ? null : findSubtopicNode(this.tree(), onScreen));
  });
  private readonly listedSubtopics = computed(() => flattenSubtopics(this.shownTree()));
  /** Its place in the menu, whatever its depth; -1 when none is named. */
  private readonly subtopicIndex = computed(() => this.listedSubtopics().findIndex((each) => each.id === this.currentSubtopic()?.id));
  /** Null at the first subtopic, and when none is named. */
  protected readonly previousSubtopic = computed(() => this.listedSubtopics()[this.subtopicIndex() - 1] ?? null);
  /** The first when none is named. Null at the end. */
  protected readonly nextSubtopic = computed(() => this.listedSubtopics()[this.subtopicIndex() + 1] ?? null);
  /** The topic once it is known what is picked in it, so that no other lesson is asked for first. */
  protected readonly lessonTopic = computed(() =>
    this.subtopic() === undefined || this.selectedSubtopic() || !this.loadingTree() ? this.topic() : null,
  );
  /** With the topic's name, as a subtopic such as "Basics" says little alone. */
  protected readonly subtopicSearch = computed(() => {
    const topic = this.topic();
    const subtopic = this.currentSubtopic();
    return topic && subtopic ? `${topic.name} ${subtopic.name}` : null;
  });
  /** Where a question of the user's own starts: the picked subtopic, or else the one on screen. The editor can change it. */
  protected readonly newQuestionSubtopicId = computed(
    () => this.selectedSubtopic()?.id ?? this.store.current()?.subtopicId ?? this.tree()[0]?.id ?? null,
  );
  /** A list of one, so each question gets its own fresh elements. */
  protected readonly shown = computed(() => {
    const item = this.store.current();
    return item ? [item] : [];
  });

  protected readonly deletingItem = signal<ItemSummary | null>(null);
  protected readonly deleteBusy = signal(false);
  protected readonly deleteError = signal<string | null>(null);

  constructor() {
    this.typed$.pipe(debounceTime(TYPING_DELAY_MS), takeUntilDestroyed()).subscribe((words) => this.search(words));
    // Progress bars and "% done" of the topic and its subtopics follow every answer.
    this.store.progressSaved.pipe(takeUntilDestroyed()).subscribe(() => this.loadTopic(this.id()));
    effect(() => {
      const topicId = this.id();
      untracked(() => this.loadTopic(topicId));
    });
    // By the id in the URL, so that reloading the tree does not throw the user back to another page.
    effect(() => {
      const topicId = this.id();
      const subtopicId = this.subtopic() ?? null;
      untracked(() => this.store.open(topicId, subtopicId));
    });
  }

  /** Looks through the whole topic, so a picked subtopic is let go; one can be picked again among the results. */
  private search(words: string): void {
    this.store.search.set(words);
    if (words.trim() && this.subtopic() !== undefined) {
      this.showAllItems();
    } else {
      this.store.applyFilters();
    }
  }

  protected selectSubtopic(subtopicId: number): void {
    this.router.navigate([], { queryParams: { subtopic: subtopicId }, queryParamsHandling: 'merge', replaceUrl: true });
    // Best effort: a failed save only means "Continue" points at the previous place.
    this.progressService.saveResumePoint(this.id(), subtopicId, null).subscribe({ error: () => undefined });
  }

  protected showAllItems(): void {
    this.router.navigate([], { queryParams: { subtopic: null }, queryParamsHandling: 'merge', replaceUrl: true });
  }

  protected showView(view: 'subtopics' | 'questions'): void {
    // The first view needs no parameter, so links to a topic open it.
    this.router.navigate([], {
      queryParams: { view: view === 'questions' ? view : null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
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
        this.toastService.showSuccess(`“${item.title}” deleted.`);
        this.loadTopic(this.id());
        this.store.reload();
      },
      error: (error: unknown) => {
        this.deleteBusy.set(false);
        this.deleteError.set(apiErrorMessage(error, 'Could not delete the item.'));
      },
    });
  }

  // ---- Loading ----

  private loadTopic(topicId: number): void {
    this.loadError.set(null);
    this.topicsService.getTopic(topicId).subscribe({
      next: (topic) => this.topic.set(topic),
      error: (error: unknown) => this.loadError.set(apiErrorMessage(error, 'Could not load this topic.')),
    });
    this.loadingTree.set(true);
    this.subtopicsService.listSubtopicTree(topicId).subscribe({
      next: (tree) => {
        this.tree.set(tree);
        this.loadingTree.set(false);
      },
      error: (error: unknown) => {
        this.loadingTree.set(false);
        this.loadError.set(apiErrorMessage(error, 'Could not load the subtopics.'));
      },
    });
  }
}

function keepMatching(nodes: SubtopicNode[], words: string, matching: ReadonlySet<number>, above = ''): SubtopicNode[] {
  return nodes.flatMap((node) => {
    const path = `${above} ${node.name}`;
    const children = keepMatching(node.children, words, matching, path);
    return children.length || matching.has(node.id) || matchesWords(path, words) ? [{ ...node, children }] : [];
  });
}
