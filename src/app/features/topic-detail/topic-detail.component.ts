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
import { QuickQuestionDialogComponent } from './quick-question-dialog.component';
import { SubtopicDialogComponent } from './subtopic-dialog.component';
import { SubtopicOverviewComponent } from './subtopic-overview.component';
import { ErrorBannerComponent } from '../../shared/ui/error-banner.component';

const PAGE_SIZE = 20;

/**
 * Two-pane topic page: subtopic tree on the left, the selected subtopic's items on the right. With no subtopic
 * selected, the right pane lists every item of the topic. Clicking an item shows its question and answer
 * in place; items, subtopics and the topic itself can be deleted here.
 *
 * The selected subtopic is kept in the URL (`?subtopic=`), so back navigation returns to it, and is saved as
 * the topic's resume point. Subtopics can be marked complete; items can be filtered by status.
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
    SubtopicDialogComponent,
    ConfirmDialogComponent,
    ProgressBarComponent,
    RichContentComponent,
    QuickQuestionDialogComponent,
    QuestionsCsvDialogComponent,
    ExplanationPanelComponent,
    SubtopicOverviewComponent,
  ],
  templateUrl: './topic-detail.component.html',
  styleUrl: './topic-detail.component.scss',
})
export class TopicDetailComponent {
  protected readonly access = inject(AdminAccessService);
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
  protected readonly page = signal(0);
  /** Ignores answers of item requests that a later request replaced (subtopic switched mid-load). */
  private itemsRequestId = 0;

  protected readonly completionBusy = signal(false);

  /** "Parent › Child" path of every subtopic, for the subtopic label in the all-items list. */

  protected readonly expandedItemId = signal<number | null>(null);
  protected readonly itemDetails = signal<ReadonlyMap<number, StudyItem>>(new Map());
  protected readonly detailError = signal<string | null>(null);

  protected readonly deletingItem = signal<ItemSummary | null>(null);
  /** Items whose completed checkbox is being saved. */
  protected readonly savingCompletion = signal<ReadonlySet<number>>(new Set());
  protected readonly confirmingTopicDelete = signal(false);

  /** Explanations of the opened questions, so the listen button can read them after the answer. */
  private readonly explanationContents = new Map<number, ExplanationContent>();
  protected readonly quickQuestionOpen = signal(false);
  protected readonly csvDialogOpen = signal(false);
  protected readonly subtopicDialogOpen = signal(false);
  protected readonly editingSubtopic = signal<SubtopicNode | null>(null);
  protected readonly newSubtopicParentId = signal<number | null>(null);
  protected readonly deletingSubtopic = signal<SubtopicNode | null>(null);
  protected readonly deleteBusy = signal(false);
  protected readonly deleteError = signal<string | null>(null);

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.speechService.stop();
    });
    effect(() => {
      const topicId = this.id();
      untracked(() => this.loadTopic(topicId));
    });
    effect(() => {
      const subtopic = this.selectedSubtopic();
      untracked(() => {
        this.page.set(0);
        this.loadItems(subtopic);
      });
    });
  }

  protected selectSubtopic(subtopicId: number): void {
    this.router.navigate([], { queryParams: { subtopic: subtopicId }, replaceUrl: true });
    // Best effort: a failed save only means "Continue" points at the previous place.
    this.progressService.saveResumePoint(this.id(), subtopicId, null).subscribe({ error: () => undefined });
  }

  /** Like selecting in the tree, but Back returns to the subtopic cards the user came from. */
  protected openSubtopic(subtopicId: number): void {
    this.router.navigate([], { queryParams: { subtopic: subtopicId } });
    this.progressService.saveResumePoint(this.id(), subtopicId, null).subscribe({ error: () => undefined });
    window.scrollTo({ top: 0 });
  }

  protected toggleSubtopicComplete(subtopic: SubtopicNode): void {
    this.completionBusy.set(true);
    this.progressService.setSubtopicCompleted(subtopic.id, !subtopic.completed).subscribe({
      next: () => {
        this.completionBusy.set(false);
        this.toastService.showSuccess(
          subtopic.completed ? `“${subtopic.name}” is no longer marked complete.` : `“${subtopic.name}” marked complete.`,
        );
        this.reloadTree();
        this.loadTopic(this.id(), false);
      },
      error: (error: unknown) => {
        this.completionBusy.set(false);
        this.toastService.showError(apiErrorMessage(error, 'Could not update the subtopic.'));
      },
    });
  }

  protected applyFilters(): void {
    this.page.set(0);
    this.loadItems(this.selectedSubtopic());
  }

  protected clearFilters(): void {
    this.statusFilter = null;
    this.difficultyFilter = null;
    this.tagFilter = '';
    this.applyFilters();
  }

  protected goToPage(page: number): void {
    this.page.set(page);
    this.loadItems(this.selectedSubtopic());
  }

  protected showAllItems(): void {
    this.router.navigate([], { queryParams: { subtopic: null }, replaceUrl: true });
  }

  // ---- Question and answer in place ----

  protected toggleItem(item: ItemSummary): void {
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

  /** Ticked: the user went through the question, saved as DONE; unticked: back to NOT_STARTED. */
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
      },
      error: (error: unknown) => {
        finish();
        this.toastService.showError(apiErrorMessage(error, 'Could not save the completed mark.'));
      },
    });
  }

  // ---- Deleting items and the topic ----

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
        this.loadItems(this.selectedSubtopic());
      },
      error: (error: unknown) => {
        this.deleteBusy.set(false);
        this.deleteError.set(apiErrorMessage(error, 'Could not delete the item.'));
      },
    });
  }

  protected askDeleteTopic(): void {
    this.deleteError.set(null);
    this.confirmingTopicDelete.set(true);
  }

  protected confirmDeleteTopic(): void {
    const topic = this.topic();
    if (!topic) {
      return;
    }
    this.deleteBusy.set(true);
    this.topicsService.deleteTopic(topic.id).subscribe({
      next: () => {
        this.deleteBusy.set(false);
        this.confirmingTopicDelete.set(false);
        this.toastService.showSuccess(`Topic “${topic.name}” deleted.`);
        this.router.navigate(['/topics']);
      },
      error: (error: unknown) => {
        this.deleteBusy.set(false);
        this.deleteError.set(apiErrorMessage(error, 'Could not delete the topic.'));
      },
    });
  }

  protected deleteTopicMessage(): string {
    const topic = this.topic();
    return topic
      ? `“${topic.name}”, its ${topic.subtopicCount} subtopics and ${topic.itemCount} items will be deleted. This cannot be undone.`
      : '';
  }

  // ---- Add questions ----

  protected openQuickQuestion(): void {
    this.quickQuestionOpen.set(true);
  }

  /** The dialog may stay open for another question, so only the lists are refreshed here. */
  protected onQuestionSaved(): void {
    this.toastService.showSuccess('Question added.');
    this.refreshAfterNewQuestions();
  }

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
    this.loadItems(this.selectedSubtopic());
  }

  // ---- Subtopic dialog ----

  protected openNewSubtopic(parentId: number | null): void {
    this.editingSubtopic.set(null);
    this.newSubtopicParentId.set(parentId);
    this.subtopicDialogOpen.set(true);
  }

  protected openEditSubtopic(subtopic: SubtopicNode): void {
    this.editingSubtopic.set(subtopic);
    this.subtopicDialogOpen.set(true);
  }

  protected onSubtopicSaved(subtopicId: number): void {
    this.toastService.showSuccess(this.editingSubtopic() ? 'Subtopic saved.' : 'Subtopic created.');
    this.subtopicDialogOpen.set(false);
    this.reloadTree(() => this.selectSubtopic(subtopicId));
  }

  protected askDeleteSubtopic(subtopic: SubtopicNode): void {
    this.deleteError.set(null);
    this.deletingSubtopic.set(subtopic);
  }

  protected confirmDeleteSubtopic(): void {
    const subtopic = this.deletingSubtopic();
    if (!subtopic) {
      return;
    }
    this.deleteBusy.set(true);
    this.subtopicsService.deleteSubtopic(subtopic.id).subscribe({
      next: () => {
        this.deleteBusy.set(false);
        this.deletingSubtopic.set(null);
        this.toastService.showSuccess(`Subtopic “${subtopic.name}” deleted.`);
        this.reloadTree(() => {
          if (!this.selectedSubtopic()) {
            this.router.navigate([], { queryParams: { subtopic: null }, replaceUrl: true });
          }
        });
      },
      error: (error: unknown) => {
        this.deleteBusy.set(false);
        this.deleteError.set(apiErrorMessage(error, 'Could not delete the subtopic.'));
      },
    });
  }

  protected deleteSubtopicMessage(): string {
    const subtopic = this.deletingSubtopic();
    if (!subtopic) {
      return '';
    }
    return `“${subtopic.name}”, its subtopics and their ${subtopic.totalItemCount} items will be deleted. This cannot be undone.`;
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
  private loadItems(subtopic: SubtopicNode | null): void {
    this.itemsError.set(null);
    this.itemsLoading.set(true);
    const filters = {
      status: this.statusFilter,
      difficulty: this.difficultyFilter,
      tag: this.tagFilter,
      page: this.page(),
      size: PAGE_SIZE,
    };
    const request = subtopic
      ? this.itemsService.listSubtopicItems(subtopic.id, filters, true)
      : this.itemsService.listTopicItems(this.id(), filters);
    const requestId = ++this.itemsRequestId;
    request.subscribe({
      next: (page) => {
        if (requestId !== this.itemsRequestId) {
          return;
        }
        this.items.set(page);
        this.itemsLoading.set(false);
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
