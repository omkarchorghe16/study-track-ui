import { Component, computed, effect, inject, signal, untracked, viewChild } from '@angular/core';
import { SubtopicRow } from '../../core/models/admin.models';
import { AdminService } from '../../core/services/admin.service';
import { apiErrorMessage } from '../../core/services/api-error';
import { QuestionWriterService } from '../../core/services/question-writer.service';
import { ToastService } from '../../core/services/toast.service';
import { ConfirmDialogComponent } from '../../shared/components/confirm-dialog/confirm-dialog.component';
import { WriteProgressComponent } from '../../shared/components/write-progress/write-progress.component';
import { ErrorBannerComponent } from '../../shared/ui/error-banner.component';
import { PagerComponent, pageOf } from '../../shared/ui/pager.component';
import { matchesWords } from '../../shared/util/matches-words';
import { AddQuestionDialogComponent } from './add-question-dialog.component';
import { GenerateQuestionsDialogComponent } from './generate-questions-dialog.component';
import { PendingSubtopicsComponent } from './pending-subtopics.component';

const PAGE = 20;

interface Group {
  title: string;
  rows: SubtopicRow[];
}

/** Subtopics: those waiting for approval first, then every other one, found by role, topic or name. */
@Component({
  selector: 'app-catalog-subtopics',
  imports: [
    AddQuestionDialogComponent,
    ConfirmDialogComponent,
    ErrorBannerComponent,
    GenerateQuestionsDialogComponent,
    PagerComponent,
    PendingSubtopicsComponent,
    WriteProgressComponent,
  ],
  templateUrl: './catalog-subtopics.component.html',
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
    h3 {
      margin: 4px 0;
    }
    ul {
      list-style: none;
      margin: 0;
      padding: 0;
    }
    li {
      padding: 6px 0;
      border-top: 1px solid var(--border);
    }
    .off {
      color: var(--muted);
    }
  `,
})
export class CatalogSubtopicsComponent {
  private readonly adminService = inject(AdminService);
  private readonly toastService = inject(ToastService);
  protected readonly writer = inject(QuestionWriterService);
  private readonly waiting = viewChild(PendingSubtopicsComponent);

  protected readonly pageSize = PAGE;
  protected readonly subtopics = signal<SubtopicRow[] | null>(null);
  protected readonly search = signal('');
  protected readonly page = signal(0);
  protected readonly doomed = signal<SubtopicRow | null>(null);
  protected readonly addingTo = signal<SubtopicRow | null>(null);
  protected readonly generatingFor = signal<SubtopicRow | null>(null);
  protected readonly error = signal<string | null>(null);
  /** Every word typed has to be in the role, the topic or the path. Waiting ones are listed above instead. */
  protected readonly matching = computed(() =>
    (this.subtopics() ?? []).filter((row) => !row.pending && matchesWords(`${row.role} ${row.topic} ${row.path}`, this.search())),
  );
  /** The page's rows under their role and topic. */
  protected readonly groups = computed(() => {
    const groups: Group[] = [];
    for (const row of pageOf(this.matching(), this.page(), PAGE)) {
      const title = `${row.role} › ${row.topic}`;
      if (groups.at(-1)?.title !== title) {
        groups.push({ title, rows: [] });
      }
      groups.at(-1)!.rows.push(row);
    }
    return groups;
  });

  constructor() {
    this.refresh();
    effect(() => {
      if (this.writer.written()) {
        untracked(() => this.refresh());
      }
    });
  }

  protected find(words: string): void {
    this.search.set(words);
    this.page.set(0);
  }

  protected refresh(): void {
    this.error.set(null);
    this.adminService.listSubtopics().subscribe({
      next: (subtopics) => this.subtopics.set(subtopics),
      error: (error: unknown) => this.error.set(apiErrorMessage(error, 'Could not load the subtopics.')),
    });
  }

  protected generateQuestions(count: number): void {
    const row = this.generatingFor();
    if (row) {
      this.generatingFor.set(null);
      this.writer.startCounted(row.path, row, count);
    }
  }

  protected showSubtopic(row: SubtopicRow, visible: boolean): void {
    this.patch(row.catalogSubtopicId, { visible });
    this.apply(this.adminService.setSubtopicVisible(row.catalogSubtopicId, visible), false);
  }

  protected questionAdded(row: SubtopicRow): void {
    this.addingTo.set(null);
    this.patch(row.catalogSubtopicId, { questions: row.questions + 1 });
  }

  protected deleteDoomed(): void {
    const doomed = this.doomed();
    if (doomed) {
      this.doomed.set(null);
      this.apply(this.adminService.deleteSubtopic(doomed.catalogSubtopicId), true);
    }
  }

  private patch(id: number, changes: Partial<SubtopicRow>): void {
    this.subtopics.update((rows) => (rows ?? []).map((row) => (row.catalogSubtopicId === id ? { ...row, ...changes } : row)));
  }

  private apply(change: ReturnType<AdminService['deleteSubtopic']>, reload: boolean): void {
    change.subscribe({
      next: () => {
        if (reload) {
          this.refresh();
          this.waiting()?.reload();
        }
      },
      error: (error: unknown) => {
        this.toastService.showError(apiErrorMessage(error, 'Could not save the change.'));
        this.refresh();
      },
    });
  }
}
