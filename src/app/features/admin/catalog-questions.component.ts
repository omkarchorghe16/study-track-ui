import { Component, computed, inject, signal } from '@angular/core';
import { Observable } from 'rxjs';
import { PendingQuestions } from '../../core/models/admin.models';
import { AdminService } from '../../core/services/admin.service';
import { apiErrorMessage } from '../../core/services/api-error';
import { CatalogService } from '../../core/services/catalog.service';
import { ToastService } from '../../core/services/toast.service';
import { ErrorBannerComponent } from '../../shared/ui/error-banner.component';
import { PagerComponent, pageOf } from '../../shared/ui/pager.component';
import { ApprovalToolbarComponent } from './approval-toolbar.component';
import { QuestionSearchComponent } from './question-search.component';
import { createSelection } from './selection';

/** Every question waiting for approval, grouped by its role, topic and subtopic. */
@Component({
  selector: 'app-catalog-questions',
  imports: [ApprovalToolbarComponent, ErrorBannerComponent, PagerComponent, QuestionSearchComponent],
  templateUrl: './catalog-questions.component.html',
  styles: `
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

  protected readonly pending = signal<PendingQuestions[] | null>(null);
  protected readonly page = signal(0);
  protected readonly shown = computed(() => pageOf(this.pending() ?? [], this.page()));
  protected readonly waitingCount = computed(() => (this.pending() ?? []).reduce((sum, each) => sum + each.questions.length, 0));
  /** Ticked subtopics; approving one approves all its waiting questions. */
  protected readonly selection = createSelection();
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  constructor() {
    this.reload();
  }

  protected reload(): void {
    this.adminService.listPendingQuestions().subscribe({
      next: (pending) => this.pending.set(pending),
      error: (error: unknown) => this.error.set(apiErrorMessage(error, 'Could not load what waits for approval.')),
    });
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
