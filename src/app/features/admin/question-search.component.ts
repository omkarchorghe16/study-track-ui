import { Component, computed, inject, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject, catchError, debounce, map, of, switchMap, timer } from 'rxjs';
import { FoundQuestion, FoundQuestions } from '../../core/models/admin.models';
import { AdminService } from '../../core/services/admin.service';
import { apiErrorMessage } from '../../core/services/api-error';
import { ToastService } from '../../core/services/toast.service';
import { ConfirmDialogComponent } from '../../shared/components/confirm-dialog/confirm-dialog.component';
import { RichContentComponent } from '../../shared/components/rich-content/rich-content.component';
import { ErrorBannerComponent } from '../../shared/ui/error-banner.component';
import { PagerComponent } from '../../shared/ui/pager.component';
import { EditQuestionDialogComponent } from './edit-question-dialog.component';

const PAGE = 10;
const TYPING_PAUSE_MS = 300;

interface Group {
  title: string;
  questions: FoundQuestion[];
}

/** Finds any catalog question by words. Nothing is read until something is typed, then one page at a time. */
@Component({
  selector: 'app-question-search',
  imports: [ConfirmDialogComponent, EditQuestionDialogComponent, RichContentComponent, ErrorBannerComponent, PagerComponent],
  template: `
    <h2>Find questions</h2>
    <label class="field field-search"
      ><span>Find by role, topic, subtopic or question</span><input #words type="search" (input)="find(words.value)" />
    </label>
    @if (error()) {
      <app-error-banner [message]="error()" />
    }
    @if (!search()) {
      <p class="text-muted">Type one or more words to see questions. The order of the words does not matter.</p>
    } @else if (found(); as result) {
      <p class="text-muted" role="status">{{ result.totalItems }} {{ result.totalItems === 1 ? 'question' : 'questions' }}</p>
      @for (group of groups(); track group.title) {
        <section class="card">
          <h3>{{ group.title }}</h3>
          <ul>
            @for (question of group.questions; track question.id) {
              <li>
                <div class="found">
                  <span>
                    <strong>{{ question.question }}</strong>
                    @if (question.draft) {
                      &ngsp;<span class="badge">Awaiting approval</span>
                    }
                  </span>
                  <button
                    type="button"
                    class="btn btn-small btn-edit"
                    [attr.aria-label]="'Edit question: ' + question.question"
                    (click)="editing.set(question.id)"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    class="icon-btn delete-btn"
                    title="Delete"
                    [attr.aria-label]="'Delete question: ' + question.question"
                    (click)="doomed.set(question)"
                  >
                    <svg
                      viewBox="0 0 24 24"
                      width="16"
                      height="16"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="2"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      aria-hidden="true"
                      focusable="false"
                    >
                      <path d="M3 6h18M8 6V4h8v2m-9 0 1 14h8l1-14M10 11v6M14 11v6" />
                    </svg>
                  </button>
                </div>
                @if (question.answer) {
                  <details>
                    <summary>Answer</summary>
                    @if (question.answerHtml) {
                      <app-rich-content [html]="question.answerHtml" />
                    } @else {
                      <div class="answer">{{ question.answer }}</div>
                    }
                  </details>
                }
              </li>
            }
          </ul>
        </section>
      }
      <app-pager [total]="result.totalItems" [size]="pageSize" [page]="page()" (pageChange)="turn($event)" label="questions" />
    } @else if (!error()) {
      <p class="skeleton" role="status">Searching…</p>
    }
    <app-edit-question-dialog [questionId]="editing()" (saved)="finishEdit()" (closed)="editing.set(null)" />
    <app-confirm-dialog
      [open]="!!doomed()"
      heading="Delete this question?"
      [message]="(doomed()?.question ?? '') + ' — it leaves the catalog; copies learners already have are kept.'"
      (confirmed)="deleteDoomed()"
      (cancelled)="doomed.set(null)"
    />
  `,
  styles: `
    .card {
      padding: 10px 16px;
      margin-bottom: 8px;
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
      padding: 8px 0;
      border-top: 1px solid var(--border);
      overflow-wrap: anywhere;
    }
    .found {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 8px;
    }
    .found > span {
      flex: 1;
    }
    .answer {
      white-space: pre-wrap;
    }
  `,
})
export class QuestionSearchComponent {
  private readonly adminService = inject(AdminService);
  private readonly toastService = inject(ToastService);
  /** A question was corrected or deleted. */
  readonly changed = output<void>();
  protected readonly editing = signal<number | null>(null);
  protected readonly doomed = signal<FoundQuestion | null>(null);
  private readonly asked = new Subject<{ search: string; page: number; wait: number }>();

  protected readonly pageSize = PAGE;
  protected readonly search = signal('');
  protected readonly page = signal(0);
  protected readonly found = signal<FoundQuestions | null>(null);
  protected readonly error = signal<string | null>(null);
  /** The page's questions under their role, topic and subtopic. */
  protected readonly groups = computed(() => {
    const groups: Group[] = [];
    for (const question of this.found()?.items ?? []) {
      const title = `${question.role} › ${question.topic} › ${question.path}`;
      if (groups.at(-1)?.title !== title) {
        groups.push({ title, questions: [] });
      }
      groups.at(-1)!.questions.push(question);
    }
    return groups;
  });

  constructor() {
    this.asked
      .pipe(
        debounce(({ wait }) => timer(wait)),
        // A newer search drops the answer still on its way.
        switchMap(({ search, page }) =>
          search
            ? this.adminService.searchQuestions(search, page, PAGE).pipe(
                map((found) => ({ found, error: null })),
                catchError((error: unknown) => of({ found: null, error: apiErrorMessage(error, 'Could not search the questions.') })),
              )
            : of({ found: null, error: null }),
        ),
        takeUntilDestroyed(),
      )
      .subscribe(({ found, error }) => {
        this.found.set(found);
        this.error.set(error);
      });
  }

  protected find(words: string): void {
    const search = words.trim();
    this.search.set(search);
    this.page.set(0);
    this.found.set(null);
    this.error.set(null);
    this.asked.next({ search, page: 0, wait: TYPING_PAUSE_MS });
  }

  protected finishEdit(): void {
    this.editing.set(null);
    this.changed.emit();
    this.turn(this.page());
  }

  protected deleteDoomed(): void {
    const doomed = this.doomed();
    if (!doomed) {
      return;
    }
    this.doomed.set(null);
    this.adminService.deleteQuestion(doomed.id).subscribe({
      next: () => {
        this.toastService.showSuccess('Question deleted.');
        this.changed.emit();
        // The last one of a page leaves the page empty, so step back.
        this.turn(this.found()?.items.length === 1 ? Math.max(0, this.page() - 1) : this.page());
      },
      error: (error: unknown) => this.toastService.showError(apiErrorMessage(error, 'Could not delete the question.')),
    });
  }

  protected turn(page: number): void {
    this.page.set(page);
    this.asked.next({ search: this.search(), page, wait: 0 });
  }
}
