import { Component, computed, inject, signal } from '@angular/core';
import { Observable } from 'rxjs';
import { PendingQuestions } from '../../core/models/admin.models';
import { AdminService } from '../../core/services/admin.service';
import { apiErrorMessage } from '../../core/services/api-error';
import { ToastService } from '../../core/services/toast.service';
import { RichContentComponent } from '../../shared/components/rich-content/rich-content.component';
import { ErrorBannerComponent } from '../../shared/ui/error-banner.component';
import { PagerComponent, pageOf } from '../../shared/ui/pager.component';
import { ApprovalToolbarComponent } from './approval-toolbar.component';
import { EditQuestionDialogComponent } from './edit-question-dialog.component';
import { QuestionSearchComponent } from './question-search.component';
import { createSelection } from './selection';

/** Every question waiting for approval, grouped by its role, topic and subtopic. */
@Component({
  selector: 'app-catalog-questions',
  imports: [
    ApprovalToolbarComponent,
    EditQuestionDialogComponent,
    RichContentComponent,
    ErrorBannerComponent,
    PagerComponent,
    QuestionSearchComponent,
  ],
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
    .options {
      margin: 4px 0;
    }
  `,
})
export class CatalogQuestionsComponent {
  private readonly adminService = inject(AdminService);
  private readonly toastService = inject(ToastService);

  protected readonly pending = signal<PendingQuestions[] | null>(null);
  protected readonly page = signal(0);
  /** Every role with waiting questions, and how many. */
  protected readonly roles = computed(() => {
    const counts = new Map<string, number>();
    for (const each of this.pending() ?? []) {
      counts.set(each.role, (counts.get(each.role) ?? 0) + each.questions.length);
    }
    return [...counts].map(([name, waiting]) => ({ name, waiting })).sort((a, b) => a.name.localeCompare(b.name));
  });
  private readonly pickedRole = signal('');
  /** The role the list is narrowed to; '' for all, also once nothing of the picked role waits any more. */
  protected readonly role = computed(() => (this.roles().some((each) => each.name === this.pickedRole()) ? this.pickedRole() : ''));
  /** What the list, Select all and the approve buttons cover. */
  protected readonly listed = computed(() => (this.pending() ?? []).filter((each) => !this.role() || each.role === this.role()));
  protected readonly shown = computed(() => pageOf(this.listed(), this.page()));
  protected readonly listedCount = computed(() => this.listed().reduce((sum, each) => sum + each.questions.length, 0));
  protected readonly waitingCount = computed(() => this.roles().reduce((sum, each) => sum + each.waiting, 0));
  /** Ticked subtopics; approving one approves all its waiting questions. */
  protected readonly selection = createSelection();
  /** The waiting question open in the edit dialog. */
  protected readonly editing = signal<number | null>(null);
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

  /** Ticks of another role would be out of sight, so they are cleared. */
  protected pickRole(role: string): void {
    this.pickedRole.set(role);
    this.page.set(0);
    this.selection.set([]);
  }

  protected selectAll(all: boolean): void {
    this.selection.set(all ? this.listed().map((each) => each.catalogSubtopicId) : []);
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

  protected finishEdit(): void {
    this.editing.set(null);
    this.reload();
  }

  protected reject(questionId: number): void {
    this.run(this.adminService.deleteQuestion(questionId), 'Question deleted.');
  }

  private picked(): PendingQuestions[] {
    return this.listed().filter((each) => this.selection.ids().has(each.catalogSubtopicId));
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
