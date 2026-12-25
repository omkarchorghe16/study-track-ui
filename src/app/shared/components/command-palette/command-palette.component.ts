import { Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { Observable, catchError, debounceTime, distinctUntilChanged, forkJoin, map, of, switchMap } from 'rxjs';
import { SearchResult, SubtopicMatch } from '../../../core/models/search.models';
import { Topic } from '../../../core/models/topic.models';
import { SearchService } from '../../../core/services/search.service';
import { TopicsService } from '../../../core/services/topics.service';

interface Command {
  label: string;
  hint: string;
  run: () => void;
}

interface Found {
  /** What was typed when this was looked up; older answers are not shown. */
  query: string;
  subtopics: SubtopicMatch[];
  questions: SearchResult[];
}

const NOTHING: Found = { query: '', subtopics: [], questions: [] };

/** For comparing names: "Multi-threading" and "multithreading" are the same. */
function squash(text: string): string {
  return text.toLowerCase().replace(/[^\p{L}\p{N}+#]/gu, '');
}

/** Ctrl or Cmd+K: search the topics, subtopics and questions, and open one. */
@Component({
  selector: 'app-command-palette',
  standalone: true,
  host: { '(document:keydown)': 'onShortcut($event)' },
  template: `
    <!-- eslint-disable-next-line @angular-eslint/template/click-events-have-key-events, @angular-eslint/template/interactive-supports-focus -- backdrop click; Escape closes it -->
    <dialog #dialog class="app-dialog" aria-label="Search" (click)="$event.target === dialog && close()">
      <input
        #box
        type="text"
        class="input"
        role="combobox"
        aria-expanded="true"
        aria-controls="commands"
        aria-label="Search topic or question"
        [attr.aria-activedescendant]="'command-' + active()"
        placeholder="Search topic or question…"
        autocomplete="off"
        [value]="query()"
        (input)="type(box.value)"
        (keydown)="onKey($event)"
      />
      <ul id="commands" role="listbox">
        @for (command of commands(); track $index) {
          <!-- eslint-disable-next-line @angular-eslint/template/interactive-supports-focus -- arrow keys in the search box move through the options -->
          <li
            [id]="'command-' + $index"
            role="option"
            [attr.aria-selected]="$index === active()"
            (mousemove)="active.set($index)"
            (click)="choose(command)"
            (keydown.enter)="choose(command)"
          >
            <span>{{ command.label }}</span><small>{{ command.hint }}</small>
          </li>
        } @empty {
          <li class="none">{{ searching() ? 'Searching…' : 'Nothing matches.' }}</li>
        }
      </ul>
    </dialog>
  `,
  styles: [
    `
      dialog {
        width: min(600px, calc(100vw - 32px));
        margin-top: 12vh;
        padding: 10px;
      }
      .input {
        width: 100%;
        padding: 11px 12px;
        border: 1px solid var(--border);
        border-radius: 6px;
        background: var(--sunken);
        color: var(--text);
      }
      ul {
        list-style: none;
        margin: 8px 0 0;
        padding: 0;
        max-height: 50vh;
        overflow: auto;
      }
      li {
        display: flex;
        justify-content: space-between;
        gap: 12px;
        padding: 9px 10px;
        border-radius: 6px;
        cursor: pointer;
        font-size: var(--text-md);
      }
      li[aria-selected='true'] {
        background: color-mix(in srgb, var(--primary) 18%, transparent);
      }
      small {
        color: var(--muted);
        white-space: nowrap;
      }
      .none {
        color: var(--muted);
        cursor: default;
      }
    `,
  ],
})
export class CommandPaletteComponent {
  private readonly router = inject(Router);
  private readonly topicsService = inject(TopicsService);
  private readonly searchService = inject(SearchService);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  protected readonly query = signal('');
  protected readonly active = signal(0);
  private readonly topics = signal<Topic[]>([]);
  private readonly found = signal<Found>(NOTHING);

  /** Still waiting for the subtopics and questions of what is typed now. */
  protected readonly searching = computed(() => this.query().trim().length >= 2 && this.found().query !== this.query().trim());

  protected readonly commands = computed<Command[]>(() => {
    const query = this.query().trim();
    const go = (path: unknown[], queryParams?: object) => () => void this.router.navigate(path, { queryParams });
    const words = query.split(/\s+/).map(squash).filter(Boolean);
    const topics = this.topics()
      .filter((topic) => words.every((word) => squash(topic.name).includes(word)))
      .map((topic) => ({ label: topic.name, hint: 'Topic', run: go(['/topics', topic.id]) }));
    const found = this.found();
    if (query.length < 2 || found.query !== query) {
      return topics;
    }
    return [
      ...topics,
      ...found.subtopics.map((match) => ({
        label: match.path,
        hint: `Subtopic · ${match.topicName}`,
        // A subtopic without questions of its own is opened in its topic, where its parts are listed.
        run: match.itemCount
          ? go(['/subtopics', match.subtopicId, 'study'])
          : go(['/topics', match.topicId], { subtopic: match.subtopicId }),
      })),
      ...found.questions.map((question) => ({
        label: question.title,
        hint: `Question · ${question.topicName}`,
        run: go(['/subtopics', question.subtopicId, 'study'], { item: question.itemId }),
      })),
      ...(found.questions.length
        ? [{ label: `All questions matching “${query}”`, hint: 'Filter by type and difficulty', run: go(['/search'], { q: query }) }]
        : []),
    ];
  });

  constructor() {
    toObservable(this.query)
      .pipe(
        map((query) => query.trim()),
        debounceTime(250),
        distinctUntilChanged(),
        switchMap((query) => (query.length < 2 ? of(NOTHING) : this.lookUp(query))),
        takeUntilDestroyed(),
      )
      .subscribe((found) => this.found.set(found));
  }

  /** A failed call only leaves its part of the list empty. */
  private lookUp(query: string): Observable<Found> {
    const questions = (text: string) =>
      this.searchService.searchItems(text, null, 0, 8).pipe(
        map((page) => page.items),
        catchError(() => of<SearchResult[]>([])),
      );
    // "multi-threading" is also tried as "multithreading".
    const joined = query.replace(/(\p{L})-(?=\p{L})/gu, '$1');
    return forkJoin({
      subtopics: this.searchService.searchSubtopics(query).pipe(catchError(() => of<SubtopicMatch[]>([]))),
      asTyped: questions(query),
      joined: joined === query ? of<SearchResult[]>([]) : questions(joined),
    }).pipe(
      map(({ subtopics, asTyped, joined: more }) => ({
        query,
        subtopics,
        questions: [...new Map([...asTyped, ...more].map((each) => [each.itemId, each])).values()],
      })),
    );
  }

  open(): void {
    const dialog = this.dialog().nativeElement;
    if (dialog.open) {
      return;
    }
    this.type('');
    dialog.showModal();
    dialog.querySelector('input')?.focus();
    this.topicsService.listTopics().subscribe({ next: (topics) => this.topics.set(topics), error: () => undefined });
  }

  protected close(): void {
    this.dialog().nativeElement.close();
  }

  protected type(query: string): void {
    this.query.set(query);
    this.active.set(0);
  }

  protected onShortcut(event: KeyboardEvent): void {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      this.open();
    }
  }

  protected onKey(event: KeyboardEvent): void {
    const count = this.commands().length;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (count) {
        this.active.update((index) => (index + (event.key === 'ArrowDown' ? 1 : count - 1)) % count);
        this.dialog().nativeElement.querySelector(`#command-${this.active()}`)?.scrollIntoView({ block: 'nearest' });
      }
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const command = this.commands()[this.active()];
      if (command) {
        this.choose(command);
      }
    }
  }

  protected choose(command: Command): void {
    this.close();
    command.run();
  }
}
