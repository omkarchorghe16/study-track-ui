import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { Observable } from 'rxjs';
import { ContentSubtopic, PendingQuestions } from '../../core/models/admin.models';
import { AdminCatalogTrack } from '../../core/models/catalog.models';
import { AdminService } from '../../core/services/admin.service';
import { apiErrorMessage } from '../../core/services/api-error';
import { CatalogService } from '../../core/services/catalog.service';
import { QuestionWriterService } from '../../core/services/question-writer.service';
import { ToastService } from '../../core/services/toast.service';
import { WriteProgressComponent } from '../../shared/components/write-progress/write-progress.component';
import { ErrorBannerComponent } from '../../shared/ui/error-banner.component';
import { PagerComponent, pageOf } from '../../shared/ui/pager.component';
import { ApprovalToolbarComponent } from './approval-toolbar.component';
import { CatalogTopicPickerComponent } from './catalog-topic-picker.component';
import { createSelection } from './selection';

/** Questions by subtopic: all that wait for approval first, then those of one topic. */
@Component({
  selector: 'app-catalog-questions',
  imports: [ApprovalToolbarComponent, CatalogTopicPickerComponent, ErrorBannerComponent, PagerComponent, WriteProgressComponent],
  templateUrl: './catalog-questions.component.html',
  styles: `
    h2 {
      font-size: 1rem;
    }
    .card {
      padding: 10px 16px;
      margin-bottom: 8px;
    }
    .row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    li {
      margin-bottom: 6px;
    }
  `,
})
export class CatalogQuestionsComponent {
  private readonly adminService = inject(AdminService);
  private readonly catalogService = inject(CatalogService);
  private readonly toastService = inject(ToastService);
  protected readonly writer = inject(QuestionWriterService);

  protected readonly pending = signal<PendingQuestions[] | null>(null);
  protected readonly page = signal(0);
  protected readonly shown = computed(() => pageOf(this.pending() ?? [], this.page()));
  protected readonly waitingCount = computed(() => (this.pending() ?? []).reduce((sum, each) => sum + each.questions.length, 0));
  /** Ticked subtopics; approving one approves all its waiting questions. */
  protected readonly selection = createSelection();
  protected readonly busy = signal(false);
  protected readonly tracks = signal<AdminCatalogTrack[]>([]);
  protected readonly topicId = signal<number | null>(null);
  protected readonly content = signal<ContentSubtopic[] | null>(null);
  protected readonly leaves = computed(() => {
    const all = this.content() ?? [];
    return all.filter((each) => !all.some((other) => other.path.startsWith(`${each.path} › `)));
  });
  protected readonly error = signal<string | null>(null);

  constructor() {
    this.reload();
    this.catalogService.listCatalogVisibility().subscribe({
      next: (tracks) => this.tracks.set(tracks),
      error: (error: unknown) => this.error.set(apiErrorMessage(error, 'Could not load the catalog.')),
    });
    effect(() => {
      if (this.writer.written()) {
        untracked(() => this.reload());
      }
    });
  }

  protected reload(): void {
    this.adminService.listPendingQuestions().subscribe({
      next: (pending) => this.pending.set(pending),
      error: (error: unknown) => this.error.set(apiErrorMessage(error, 'Could not load what waits for approval.')),
    });
    const topicId = this.topicId();
    if (topicId !== null) {
      this.adminService.listContent(topicId).subscribe({
        next: (content) => this.topicId() === topicId && this.content.set(content),
        error: (error: unknown) => this.error.set(apiErrorMessage(error, 'Could not load the topic.')),
      });
    }
  }

  protected selectTopic(topicId: number | null): void {
    this.topicId.set(topicId);
    this.content.set(null);
    this.error.set(null);
    this.reload();
  }

  protected waitingIn(subtopic: ContentSubtopic): number {
    return subtopic.questions.filter((question) => question.draft).length;
  }

  protected selectAll(all: boolean): void {
    this.selection.set(all ? (this.pending() ?? []).map((each) => each.catalogSubtopicId) : []);
  }

  /** How many questions the ticked subtopics hold. */
  protected selectedCount(): number {
    return this.picked().reduce((sum, each) => sum + each.questions.length, 0);
  }

  protected approveSelected(): void {
    this.approve(this.picked());
  }

  protected approve(groups: PendingQuestions[]): void {
    const ids = groups.flatMap((group) => group.questions.map((question) => question.id));
    const done = ids.length === 1 ? 'Question approved.' : `${ids.length} questions approved.`;
    this.run(this.adminService.approveQuestions(ids), done);
  }

  protected reject(questionId: number): void {
    this.run(this.adminService.deleteQuestion(questionId), 'Question deleted.');
  }

  protected generate(subtopic: ContentSubtopic): void {
    this.writer.start(subtopic.path, [subtopic]);
  }

  protected generateAll(): void {
    this.writer.start('This topic', this.leaves());
  }

  protected sendToMyTopics(): void {
    this.catalogService.syncAll().subscribe({
      next: ({ added, skipped }) =>
        this.toastService.showSuccess(
          `Added ${added} new questions to your topics${skipped ? `; ${skipped} have no matching subtopic` : ''}.`,
        ),
      error: (error: unknown) => this.toastService.showError(apiErrorMessage(error, 'Could not send the questions.')),
    });
  }

  private picked(): PendingQuestions[] {
    return (this.pending() ?? []).filter((each) => this.selection.ids().has(each.catalogSubtopicId));
  }

  private run(change: Observable<unknown>, done: string): void {
    this.busy.set(true);
    change.subscribe({
      next: () => {
        this.busy.set(false);
        this.selection.set([]);
        this.toastService.showSuccess(done);
        this.reload();
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.toastService.showError(apiErrorMessage(error, 'Could not change it.'));
        this.reload();
      },
    });
  }
}
