import { DatePipe } from '@angular/common';
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { EMPTY, Observable, Subscription, expand, tap } from 'rxjs';
import { DocumentCheck, DocumentPreview, DocumentPreviewItem } from '../../core/models/catalog.models';
import { apiErrorMessage } from '../../core/services/api-error';
import { CatalogService } from '../../core/services/catalog.service';
import { RichContentComponent } from '../../shared/components/rich-content/rich-content.component';

const MAX_FILE_BYTES = 20 * 1024 * 1024;

interface SubtopicGroup {
  name: string;
  isNew: boolean;
  items: DocumentPreviewItem[];
}

interface TopicGroup {
  name: string;
  isNew: boolean;
  roles: string[];
  subtopics: SubtopicGroup[];
}

/** Questions grouped by topic, then subtopic, in document order. Items without a topic are left out. */
function groupByTopic(items: readonly DocumentPreviewItem[]): TopicGroup[] {
  const topics = new Map<string, TopicGroup>();
  for (const item of items) {
    if (!item.topic) {
      continue;
    }
    const key = item.topic.toLowerCase();
    let topic = topics.get(key);
    if (!topic) {
      topic = { name: item.topic, isNew: item.newTopic, roles: item.roles, subtopics: [] };
      topics.set(key, topic);
    }
    const name = item.subtopic ?? 'General';
    let subtopic = topic.subtopics.find((each) => each.name.toLowerCase() === name.toLowerCase());
    if (!subtopic) {
      subtopic = { name, isNew: item.newSubtopic, items: [] };
      topic.subtopics.push(subtopic);
    }
    subtopic.items.push(item);
  }
  return [...topics.values()];
}

/** A question as plain text for comparing; one with code is marked so that it has to match exactly. */
function plainText(html: string): string {
  const body = new DOMParser().parseFromString(html, 'text/html').body;
  const text = (body.textContent ?? '').replace(/\s+/g, ' ').trim();
  return text && body.querySelector('pre') ? '``` ' + text : text;
}

/** Admin only: reads a Word or PDF document with AI and shows its questions by topic, formatting kept. Adds no question. */
@Component({
  selector: 'app-document-preview',
  standalone: true,
  imports: [DatePipe, RichContentComponent],
  template: `
    <section class="card panel" aria-labelledby="document-preview-heading">
      <h2 id="document-preview-heading">Preview questions from a Word or PDF document</h2>
      @if (done()) {
        <p class="success" role="status">
          ✓ File read successfully: {{ questionCount() }} {{ questionCount() === 1 ? 'question' : 'questions' }} previewed,
          {{ questionCount() - duplicates().size }} new and {{ duplicates().size }} duplicate.
        </p>
        @if (duplicates().size) {
          <p class="warning" role="alert">Duplicate questions are marked below and will be left out when saving is added.</p>
        }
      }
      <p class="text-muted">
        For your own notes of questions and answers. AI finds each question and suggests its topic and subtopic. The text, tables, code and
        pictures shown are your document's; a PDF gives its text only, without pictures or tables. Its text is sent to your AI provider.
        <b>No question is saved yet</b>; only the file and its questions are noted, to point out repeats.
      </p>
      <label class="field"
        ><span>Word or PDF file (.docx or .pdf)</span>
        <input type="file" accept=".docx,.pdf" [disabled]="busy()" (change)="onFileChosen($event)" />
      </label>
      @if (before(); as earlier) {
        <p class="warning" role="alert">
          This file was already imported as “{{ earlier.previewedAs }}” on {{ earlier.previewedAt | date: 'medium' }}. Reading it again uses
          AI calls.
        </p>
      }
      <button type="button" class="btn btn-primary" [disabled]="!file() || checking() || busy() || done()" (click)="read()">
        {{ next() && !finished() ? 'Continue reading' : before() && !done() ? 'Read anyway' : 'Read document' }}
      </button>
      @if (busy()) {
        <div class="reading" role="status">
          <progress aria-label="Reading the document" [attr.value]="parts() ? next() : null" [max]="parts() || 1"></progress>
          <span>Reading part {{ parts() ? (next() < parts() ? next() + 1 : parts()) + ' of ' + parts() : '1' }}…</span>
        </div>
      }
      @if (error()) {
        <p class="load-error" role="alert">{{ error() }}</p>
      }

      @if (next()) {
        <div class="summary" role="status">
          <p>
            <b>{{ questionCount() }}</b> questions about <b>{{ topics().length }}</b> topics
            {{ finished() ? '' : '(so far: ' + next() + ' of ' + parts() + ' parts read)' }}
          </p>
          <ul>
            @for (topic of topics(); track topic.name) {
              <li>
                <b>{{ topic.name }}</b>{{ topic.isNew ? ' (new topic)' : ' (in ' + topic.roles.length + ' roles)' }}:
                @for (subtopic of topic.subtopics; track subtopic.name; let last = $last) {
                  {{ subtopic.name }} {{ subtopic.items.length }}{{ subtopic.isNew ? ' (new)' : '' }}{{ last ? '' : ', ' }}
                }
              </li>
            }
          </ul>
        </div>
        @for (topic of topics(); track topic.name) {
          <h3>{{ topic.name }}</h3>
          @for (subtopic of topic.subtopics; track subtopic.name) {
            <h4>{{ subtopic.name }}</h4>
            @for (item of subtopic.items; track $index) {
              <article class="entry">
                @if (duplicates().get(item); as source) {
                  <p class="warning">Duplicate: already in {{ source }}. It will not be imported.</p>
                }
                <app-rich-content class="question" [html]="item.questionHtml" [allowInlineImages]="true" />
                <app-rich-content [html]="item.answerHtml" [allowInlineImages]="true" emptyText="No answer in the document." />
              </article>
            }
          }
        }
        @if (unplaced().length) {
          <h3>Not recognised as a question</h3>
          <p class="text-muted">Check that nothing you need is here.</p>
          @for (item of unplaced(); track $index) {
            <article class="entry">
              <app-rich-content [html]="item.answerHtml" [allowInlineImages]="true" />
            </article>
          }
        }
      }
    </section>
  `,
  styles: [
    `
      .panel {
        padding: 18px;
        margin-top: 24px;
      }
      .panel h2 {
        margin: 0 0 6px;
      }
      .panel p {
        margin: 0 0 12px;
        font-size: var(--text-sm);
      }
      .success,
      .warning {
        padding: 10px 12px;
        border: 1px solid var(--positive);
        border-radius: var(--radius-sm);
        color: var(--positive-text);
      }
      .warning {
        border-color: var(--accent);
        color: var(--text);
      }
      .reading {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 10px;
        margin-top: 12px;
        font-size: var(--text-sm);
      }
      progress {
        flex: 1 1 240px;
        height: 8px;
        accent-color: var(--primary);
      }
      .summary {
        margin-top: 14px;
        padding: 12px 14px;
        border: 1px solid var(--primary);
        border-radius: var(--radius-sm);
        font-size: var(--text-sm);
      }
      .summary ul {
        margin: 0;
        padding-left: 18px;
      }
      .entry {
        margin-bottom: 12px;
        padding: 12px 14px;
        border: 1px solid var(--border);
        border-radius: var(--radius-sm);
        overflow-x: auto;
      }
      .entry .question {
        font-weight: 600;
      }
    `,
  ],
})
export class DocumentPreviewComponent {
  private readonly catalogService = inject(CatalogService);
  private readonly destroyRef = inject(DestroyRef);
  private reading: Subscription | null = null;

  protected readonly file = signal<File | null>(null);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly items = signal<DocumentPreviewItem[]>([]);
  protected readonly parts = signal(0);
  /** The part to read next; also how many have been read. */
  protected readonly next = signal(0);
  protected readonly finished = computed(() => this.parts() > 0 && this.next() >= this.parts());
  protected readonly topics = computed(() => groupByTopic(this.items()));
  protected readonly unplaced = computed(() => this.items().filter((item) => !item.topic));
  protected readonly questionCount = computed(() => this.items().length - this.unplaced().length);

  protected readonly checking = signal(false);
  /** Set when this very file was read before. */
  protected readonly before = signal<DocumentCheck | null>(null);
  /** Every part is read and the file is noted. */
  protected readonly done = signal(false);
  /** Questions known already, with where. */
  protected readonly duplicates = signal<ReadonlyMap<DocumentPreviewItem, string>>(new Map());
  private hash = '';
  private checkRequest: Subscription | null = null;

  protected onFileChosen(event: Event): void {
    const chosen = (event.target as HTMLInputElement).files?.item(0) ?? null;
    this.reading?.unsubscribe();
    this.checkRequest?.unsubscribe();
    this.busy.set(false);
    this.checking.set(false);
    this.before.set(null);
    this.done.set(false);
    this.duplicates.set(new Map());
    this.hash = '';
    this.file.set(null);
    this.error.set(null);
    this.items.set([]);
    this.parts.set(0);
    this.next.set(0);
    if (!chosen) {
      return;
    }
    if (!/\.(docx|pdf)$/i.test(chosen.name)) {
      this.error.set('Choose a .docx or .pdf file.');
    } else if (chosen.size > MAX_FILE_BYTES) {
      this.error.set('The file is larger than 20 MB. Split it into smaller files.');
    } else {
      this.file.set(chosen);
      this.check(chosen);
    }
  }

  private check(file: File): void {
    this.checking.set(true);
    this.checkRequest = this.catalogService.checkDocument(file).subscribe({
      next: (check) => {
        this.checking.set(false);
        this.hash = check.hash;
        this.before.set(check.previewedAs ? check : null);
      },
      error: (error: unknown) => {
        this.checking.set(false);
        this.file.set(null);
        this.error.set(apiErrorMessage(error, 'Could not check the file.'));
      },
    });
  }

  /** Notes the file and marks the questions that are known already. */
  private record(file: File): void {
    const questions = this.topics().flatMap((topic) => topic.subtopics.flatMap((subtopic) => subtopic.items));
    this.busy.set(true);
    this.reading = this.catalogService
      .recordPreview(
        file.name,
        this.hash,
        questions.map((item) => plainText(item.questionHtml ?? '')),
      )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ duplicates }) => {
          this.duplicates.set(new Map(duplicates.map((each) => [questions[each.index], each.source])));
          this.busy.set(false);
          this.done.set(true);
        },
        error: (error: unknown) => {
          this.busy.set(false);
          this.error.set(apiErrorMessage(error, 'Read, but could not check for duplicates.'));
        },
      });
  }

  /** Reads part after part; after a failure it carries on from the part that failed. */
  protected read(): void {
    const file = this.file();
    if (!file) {
      return;
    }
    this.error.set(null);
    // Everything is read already and only the duplicate check failed: ask for that again.
    if (this.finished()) {
      this.record(file);
      return;
    }
    this.busy.set(true);
    this.reading = this.readPart(file)
      .pipe(
        expand(() => (this.finished() ? EMPTY : this.readPart(file))),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        error: (error: unknown) => {
          this.busy.set(false);
          this.error.set(apiErrorMessage(error, 'Could not read the document.'));
        },
        complete: () => this.record(file),
      });
  }

  /** Reads the next part and records what it found. */
  private readPart(file: File): Observable<DocumentPreview> {
    return this.catalogService.previewDocument(file, this.next()).pipe(
      tap((preview) => {
        this.parts.set(preview.parts);
        this.items.update((items) => [...items, ...preview.items]);
        this.next.update((part) => part + 1);
      }),
    );
  }
}
