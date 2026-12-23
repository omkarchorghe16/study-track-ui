import { Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { catchError, debounceTime, distinctUntilChanged, map, of, switchMap } from 'rxjs';
import { SearchResult } from '../../../core/models/search.models';
import { Topic } from '../../../core/models/topic.models';
import { SearchService } from '../../../core/services/search.service';
import { PALETTES, ThemeService } from '../../../core/services/theme.service';
import { TopicsService } from '../../../core/services/topics.service';

interface Command {
  label: string;
  hint: string;
  run: () => void;
}

const PAGES = [
  ['Dashboard', '/dashboard'],
  ['Topics', '/topics'],
  ['Catalog', '/catalog'],
  ['Practice test', '/practice'],
  ['Saved', '/saved'],
  ['Notes', '/notes'],
  ['Import', '/import'],
  ['Search', '/search'],
  ['Settings', '/settings'],
] as const;

/** Ctrl or Cmd+K: jump to a page, a topic or a question, or change the theme. */
@Component({
  selector: 'app-command-palette',
  standalone: true,
  host: { '(document:keydown)': 'onShortcut($event)' },
  template: `
    <!-- eslint-disable-next-line @angular-eslint/template/click-events-have-key-events, @angular-eslint/template/interactive-supports-focus -- backdrop click; Escape closes it -->
    <dialog #dialog class="app-dialog" aria-label="Jump to" (click)="$event.target === dialog && close()">
      <input
        #box
        type="text"
        class="input"
        role="combobox"
        aria-expanded="true"
        aria-controls="commands"
        aria-label="Search pages, topics and questions"
        [attr.aria-activedescendant]="'command-' + active()"
        placeholder="Jump to a page, topic or question…"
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
          <li class="none">Nothing matches.</li>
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
        font-size: 0.88rem;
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
  private readonly themeService = inject(ThemeService);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  protected readonly query = signal('');
  protected readonly active = signal(0);
  private readonly topics = signal<Topic[]>([]);
  private readonly questions = signal<SearchResult[]>([]);

  protected readonly commands = computed<Command[]>(() => {
    const words = this.query().trim().toLowerCase();
    const go = (path: unknown[], queryParams?: object) => () => void this.router.navigate(path, { queryParams });
    const fixed: Command[] = [
      ...PAGES.map(([label, path]) => ({ label, hint: 'Page', run: go([path]) })),
      ...this.topics().map((topic) => ({ label: topic.name, hint: 'Topic', run: go(['/topics', topic.id]) })),
      ...PALETTES.map((palette) => ({
        label: `Theme: ${palette.label}`,
        hint: 'Appearance',
        run: () => this.themeService.changePalette(palette.value),
      })),
    ].filter((command) => command.label.toLowerCase().includes(words));
    const found =
      words.length < 2
        ? []
        : this.questions().map((question) => ({
            label: question.title,
            hint: question.topicName,
            run: go(['/subtopics', question.subtopicId, 'study'], { item: question.itemId }),
          }));
    return [...fixed, ...found];
  });

  constructor() {
    toObservable(this.query)
      .pipe(
        map((query) => query.trim()),
        debounceTime(250),
        distinctUntilChanged(),
        // A failed search only leaves the pages and topics to choose from.
        switchMap((query) =>
          query.length < 2
            ? of([])
            : this.searchService.searchItems(query, null, 0, 8).pipe(
                map((page) => page.items),
                catchError(() => of([])),
              ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((items) => this.questions.set(items));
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
