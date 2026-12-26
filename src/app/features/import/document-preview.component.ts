import { DatePipe } from '@angular/common';
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { EMPTY, Observable, Subscription, concatMap, expand, from, tap } from 'rxjs';
import {
  DocumentCheck,
  DocumentDuplicate,
  DocumentPreview,
  DocumentPreviewItem,
  ImportedQuestion,
  SaveImportedResult,
} from '../../core/models/catalog.models';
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

/** Questions per save request, and the size that ends a request early, so that pictures do not make it too large. */
const SAVE_COUNT = 20;
const SAVE_CHARACTERS = 5_000_000;

function batches(questions: readonly ImportedQuestion[]): ImportedQuestion[][] {
  const result: ImportedQuestion[][] = [];
  let size = 0;
  for (const question of questions) {
    const own = question.questionHtml.length + (question.answerHtml?.length ?? 0);
    const last = result.at(-1);
    if (!last || last.length >= SAVE_COUNT || size + own > SAVE_CHARACTERS) {
      result.push([question]);
      size = own;
    } else {
      last.push(question);
      size += own;
    }
  }
  return result;
}

/** Admin only: reads a Word or PDF document with AI and shows its questions by topic, formatting kept. Saves them, to await approval, when asked. */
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
          {{ toSave().length }} new and {{ questionCount() - toSave().length }} duplicate.
        </p>
        @if (questionCount() > toSave().length) {
          <p class="warning" role="alert">Duplicate questions are marked below and are not saved.</p>
        }
      }
      <p class="text-muted">
        For your own notes of questions and answers. AI finds each question and suggests its topic and subtopic. The text, tables, code and
        pictures shown are your document's; a PDF gives its text only, without pictures or tables. Its text is sent to your AI provider.
        Nothing is added to the catalog until you press Save.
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
        @if (done()) {
          <div class="save">
            <button type="button" class="btn btn-success" [disabled]="saving() || saved() || !canSave()" (click)="save()">
              {{ saving() ? 'Saving…' : 'Save ' + toSave().length + ' for approval' }}
            </button>
            @if (!saved() && toSave().length && !canSave()) {
              <span class="text-muted">Choose a role for every topic first.</span>
            }
          </div>
          @if (saved(); as result) {
            <p class="success" role="status">
              ✓ Saved {{ result.saved }} {{ result.saved === 1 ? 'question' : 'questions' }}, waiting for approval on the Questions tab.
              {{ result.duplicates ? result.duplicates + ' duplicates were left out.' : '' }} New topics and subtopics wait for approval on
              their tabs.
            </p>
            @for (reason of result.rejected; track $index) {
              <p class="load-error" role="alert">Not saved: {{ reason }}</p>
            }
          }
        }
        @for (topic of topics(); track topic.name) {
          <h3>{{ topic.name }}</h3>
          @if (done()) {
            <label class="field role"
              ><span>Save {{ topic.name }} under the role</span>
              <select #role [disabled]="saving() || !!saved()" (change)="chooseRole(topic.name, role.value)">
                <option value="" [selected]="!roleOf(topic)">Choose a role</option>
                @for (name of rolesFor(topic); track name) {
                  <option [value]="name" [selected]="name === roleOf(topic)">{{ name }}</option>
                }
              </select>
            </label>
          }
          @for (subtopic of topic.subtopics; track subtopic.name) {
            <h4>{{ subtopic.name }}</h4>
            @for (item of subtopic.items; track $index) {
              <article class="entry">
                @if (duplicates().get(item); as found) {
                  <p class="warning">
                    {{ found.blocked ? 'Duplicate: already in ' + found.source + '. It is not saved.' : 'Also in ' + found.source + '.' }}
                  </p>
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
      .save {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 10px;
        margin: 14px 0;
      }
      .role {
        max-width: 320px;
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
  /** Questions seen before, with where. */
  protected readonly duplicates = signal<ReadonlyMap<DocumentPreviewItem, DocumentDuplicate>>(new Map());
  /** The questions that are not blocked as duplicates. */
  protected readonly toSave = computed(() =>
    this.items().filter((item) => item.topic && item.questionHtml && !this.duplicates().get(item)?.blocked),
  );
  protected readonly saving = signal(false);
  protected readonly saved = signal<SaveImportedResult | null>(null);
  /** Every role's name, for choosing where a topic goes. */
  private readonly allRoles = signal<string[]>([]);
  private readonly chosen = signal<ReadonlyMap<string, string>>(new Map());
  protected readonly canSave = computed(() => this.toSave().length > 0 && this.toSave().every((item) => this.roleFor(item)));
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
    this.saving.set(false);
    this.saved.set(null);
    this.chosen.set(new Map());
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
        // Pictures say nothing about whether two questions are the same, and would only make the request large.
        questions.map((item) => (item.questionHtml ?? '').replace(/<img[^>]*>/g, '')),
      )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ duplicates }) => {
          this.duplicates.set(new Map(duplicates.map((each) => [questions[each.index], each])));
          this.loadRoles();
          this.busy.set(false);
          this.done.set(true);
        },
        error: (error: unknown) => {
          this.busy.set(false);
          this.error.set(apiErrorMessage(error, 'Read, but could not check for duplicates.'));
        },
      });
  }

  protected rolesFor(topic: TopicGroup): string[] {
    // The roles that have the topic come first; any role can take it.
    return [...topic.roles, ...this.allRoles().filter((role) => !topic.roles.includes(role))];
  }

  protected roleOf(topic: TopicGroup): string {
    return this.roleFor(topic.subtopics[0].items[0]);
  }

  protected chooseRole(topic: string, role: string): void {
    this.chosen.update((chosen) => new Map(chosen).set(topic.toLowerCase(), role));
  }

  /** Request after request; saving again after a failure is safe, as saved questions count as duplicates. */
  protected save(): void {
    const questions = this.toSave().map((item) => ({
      role: this.roleFor(item),
      topic: item.topic!,
      subtopic: item.subtopic ?? null,
      questionHtml: item.questionHtml!,
      answerHtml: item.answerHtml,
    }));
    const total: SaveImportedResult = { saved: 0, duplicates: 0, rejected: [] };
    this.saving.set(true);
    this.error.set(null);
    this.reading = from(batches(questions))
      .pipe(
        concatMap((batch) => this.catalogService.saveImportedQuestions(batch)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (result) => {
          total.saved += result.saved;
          total.duplicates += result.duplicates;
          total.rejected.push(...result.rejected);
        },
        error: (error: unknown) => {
          this.saving.set(false);
          this.error.set(apiErrorMessage(error, `Saved ${total.saved} questions, then saving failed. Press Save again.`));
        },
        complete: () => {
          this.saving.set(false);
          this.saved.set(total);
        },
      });
  }

  private roleFor(item: DocumentPreviewItem): string {
    return this.chosen().get(item.topic?.toLowerCase() ?? '') ?? item.suggestedRole ?? '';
  }

  private loadRoles(): void {
    this.catalogService.listCatalogVisibility().subscribe({
      next: (tracks) => this.allRoles.set(tracks.map((track) => track.name).sort((a, b) => a.localeCompare(b))),
      error: (error: unknown) => this.error.set(apiErrorMessage(error, 'Could not load the roles.')),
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
