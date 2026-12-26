import { QuestionFilterComponent } from '../../shared/components/question-filter/question-filter.component';
import { Component, DestroyRef, ElementRef, afterNextRender, effect, inject, input, signal, untracked, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Subject as RxSubject, catchError, debounceTime, map, of, switchMap } from 'rxjs';
import { QuestionFilter, difficultyLabel, itemStatusLabel, itemTypeLabel } from '../../core/models/item.models';
import { SearchPage, SearchResult } from '../../core/models/search.models';
import { Topic } from '../../core/models/topic.models';
import { apiErrorMessage } from '../../core/services/api-error';
import { SearchService } from '../../core/services/search.service';
import { TopicsService } from '../../core/services/topics.service';
import { ShellComponent } from '../../shared/components/shell/shell.component';
import { ErrorBannerComponent } from '../../shared/ui/error-banner.component';
import { EmptyStateComponent } from '../../shared/ui/empty-state.component';

const PAGE_SIZE = 20;
const TYPING_DELAY_MS = 300;

interface SearchRequest {
  query: string;
  topicId: number | null;
  page: number;
  filter: QuestionFilter;
}

/**
 * Full-text search over all items (`/search?q=&topic=`). Typing updates the URL after a short pause,
 * so results can be bookmarked and the back button works. Matching words in snippets are highlighted
 * from the API's snippet parts, never from HTML.
 */
@Component({
  selector: 'app-search',
  standalone: true,
  imports: [QuestionFilterComponent, EmptyStateComponent, ErrorBannerComponent, ShellComponent, RouterLink, FormsModule],
  templateUrl: './search.component.html',
  styleUrl: './search.component.scss',
})
export class SearchComponent {
  private readonly searchService = inject(SearchService);
  private readonly topicsService = inject(TopicsService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly queryInput = viewChild<ElementRef<HTMLInputElement>>('queryInput');

  /** Query parameters ?q= and ?topic=. */
  readonly q = input<string | undefined, unknown>(undefined, { transform: optionalText });
  readonly topic = input<number | undefined, unknown>(undefined, { transform: optionalNumber });

  protected readonly itemTypeLabel = itemTypeLabel;
  protected readonly difficultyLabel = difficultyLabel;
  protected readonly itemStatusLabel = itemStatusLabel;

  protected readonly queryText = signal('');
  protected readonly typed$ = new RxSubject<void>();
  protected readonly topics = signal<Topic[]>([]);
  protected readonly results = signal<SearchResult[]>([]);
  protected readonly totalItems = signal(0);
  protected readonly searching = signal(false);
  protected readonly searchError = signal<string | null>(null);
  protected readonly statusText = signal('');

  protected readonly filter = signal<QuestionFilter>({});
  private readonly requests$ = new RxSubject<SearchRequest>();
  private lastRequest: SearchRequest | null = null;

  constructor() {
    this.topicsService.listTopics().subscribe({
      next: (topics) => this.topics.set(topics.filter((topic) => !topic.archived)),
      error: () => this.topics.set([]),
    });
    this.typed$.pipe(debounceTime(TYPING_DELAY_MS), takeUntilDestroyed(this.destroyRef)).subscribe(() => this.updateUrl());
    // Each request catches its own error, so one failure does not end the stream of later searches.
    this.requests$
      .pipe(
        switchMap((request) => {
          this.searching.set(true);
          this.searchError.set(null);
          this.lastRequest = request;
          return this.searchService.searchItems(request.query, request.topicId, request.page, PAGE_SIZE, request.filter).pipe(
            map((page): SearchPage | { error: unknown } => page),
            catchError((error: unknown) => of({ error })),
          );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((outcome) => ('error' in outcome ? this.failSearch(outcome.error) : this.showPage(outcome)));
    effect(() => {
      const query = this.q() ?? '';
      const topicId = this.topic() ?? null;
      untracked(() => this.startSearch(query, topicId));
    });
    afterNextRender(() => this.queryInput()?.nativeElement.focus());
  }

  protected submitSearch(): void {
    this.updateUrl();
  }

  protected changeTopic(topicId: number | null): void {
    this.router.navigate([], { queryParams: { q: this.queryText().trim() || null, topic: topicId }, replaceUrl: true });
  }

  protected narrow(filter: QuestionFilter): void {
    this.filter.set(filter);
    this.startSearch(this.q() ?? '', this.topic() ?? null);
  }

  protected loadMore(): void {
    const last = this.lastRequest;
    if (last && !this.searching()) {
      this.requests$.next({ ...last, page: Math.floor(this.results().length / PAGE_SIZE) });
    }
  }

  protected retry(): void {
    if (this.lastRequest) {
      this.requests$.next(this.lastRequest);
    }
  }

  private startSearch(query: string, topicId: number | null): void {
    if (this.queryText().trim() !== query) {
      this.queryText.set(query);
    }
    if (!query) {
      this.results.set([]);
      this.totalItems.set(0);
      this.statusText.set('');
      this.searchError.set(null);
      return;
    }
    this.requests$.next({ query, topicId, page: 0, filter: untracked(this.filter) });
  }

  private updateUrl(): void {
    const query = this.queryText().trim();
    if (query === (this.q() ?? '')) {
      return;
    }
    this.router.navigate([], { queryParams: { q: query || null, topic: this.topic() ?? null }, replaceUrl: true });
  }

  private showPage(page: SearchPage): void {
    this.searching.set(false);
    this.results.update((current) => (page.page === 0 ? page.items : [...current, ...page.items]));
    this.totalItems.set(page.totalItems);
    this.statusText.set(page.totalItems === 1 ? '1 result' : `${page.totalItems} results`);
  }

  private failSearch(error: unknown): void {
    this.searching.set(false);
    this.statusText.set('');
    this.searchError.set(apiErrorMessage(error, 'Could not search your items.'));
  }
}

function optionalText(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

function optionalNumber(value: unknown): number | undefined {
  if (value === undefined || value === null || value === '') {
    return undefined;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}
