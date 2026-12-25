import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject, catchError, debounce, map, of, switchMap, timer } from 'rxjs';
import { FoundQuestion, FoundQuestions } from '../../core/models/admin.models';
import { AdminService } from '../../core/services/admin.service';
import { apiErrorMessage } from '../../core/services/api-error';
import { ErrorBannerComponent } from '../../shared/ui/error-banner.component';
import { PagerComponent } from '../../shared/ui/pager.component';

const PAGE = 10;
const TYPING_PAUSE_MS = 300;

interface Group {
  title: string;
  questions: FoundQuestion[];
}

/** Finds any catalog question by words. Nothing is read until something is typed, then one page at a time. */
@Component({
  selector: 'app-question-search',
  imports: [ErrorBannerComponent, PagerComponent],
  template: `
    <h2>Find questions</h2>
    <label class="field"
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
                <strong>{{ question.question }}</strong>
                @if (question.draft) {
                  &ngsp;<span class="badge">Awaiting approval</span>
                }
                @if (question.answer) {
                  <details>
                    <summary>Answer</summary>
                    <div class="answer">{{ question.answer }}</div>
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
    .answer {
      white-space: pre-wrap;
    }
  `,
})
export class QuestionSearchComponent {
  private readonly adminService = inject(AdminService);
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

  protected turn(page: number): void {
    this.page.set(page);
    this.asked.next({ search: this.search(), page, wait: 0 });
  }
}
