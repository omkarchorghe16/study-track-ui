import { Component, DestroyRef, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { concatMap, from, map, mergeMap, of, range } from 'rxjs';
import { BankQuestion } from '../../core/models/catalog-draft.models';
import { apiErrorMessage } from '../../core/services/api-error';
import { CatalogDraftsService } from '../../core/services/catalog-drafts.service';
import { ToastService } from '../../core/services/toast.service';
import { ErrorBannerComponent } from '../../shared/ui/error-banner.component';
import { QuestionPreviewComponent } from './question-preview.component';
import { questionsFromRows } from './question-sheet';

/** Gathers questions from a chat's answer, the Excel template or any document, to preview before importing. */
@Component({
  selector: 'app-question-import',
  imports: [ErrorBannerComponent, QuestionPreviewComponent],
  template: `
    <section class="card import" aria-labelledby="import-heading">
      <h2 id="import-heading">Import questions</h2>
      <p class="text-muted">
        Paste a JSON answer, notes or interview questions, or choose a file. You see what is new before anything is saved. Notes and
        documents are read by the AI for the topic chosen above.
      </p>
      <div class="actions-row">
        <button type="button" class="btn" [disabled]="!!busy() || topicId() === null" (click)="copyPrompt()">Copy prompt</button>
        <a class="btn" href="question-template.xlsx" download>Download Excel template</a>
      </div>
      @if (prompt()) {
        <label class="field"><span>Prompt (copy it from here)</span><textarea readonly rows="8" [value]="prompt()"></textarea></label>
      }
      <label class="field"
        ><span>Questions or notes</span><textarea #box rows="8" [value]="text()" (input)="type(box.value)"></textarea>
      </label>
      <label class="field"
        ><span>Or choose a file (.xlsx, .json, .pdf, .docx, .md, .txt, .csv)</span
        ><input type="file" accept=".xlsx,.json,.pdf,.docx,.md,.txt,.csv" (change)="readFile($event)"
      /></label>
      <button type="button" class="btn btn-primary" [disabled]="!!busy() || (!text().trim() && !document())" (click)="check()">
        {{ busy() || 'Check questions' }}
      </button>
      @if (error()) {
        <app-error-banner [message]="error()" />
      }
    </section>
    @if (found().length) {
      <app-question-preview [questions]="found()" [paths]="paths()" (imported)="imported.emit()" />
    }
  `,
  styles: `
    .import {
      padding: 18px 20px;
      margin-top: 16px;
    }
    textarea {
      width: 100%;
      font-family: monospace;
    }
    .field {
      margin: 12px 0;
    }
  `,
})
export class QuestionImportComponent {
  private readonly draftsService = inject(CatalogDraftsService);
  private readonly toastService = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  readonly topicId = input.required<number | null>();
  /** The topic's lowest-level subtopics, offered when a row is corrected. */
  readonly paths = input<string[]>([]);
  readonly imported = output<void>();

  protected readonly text = signal('');
  /** A chosen file that the AI has to read. */
  protected readonly document = signal<File | null>(null);
  protected readonly found = signal<BankQuestion[]>([]);
  /** Shown only when the browser would not let the app use the clipboard. */
  protected readonly prompt = signal('');
  /** What is happening, or empty. */
  protected readonly busy = signal('');
  protected readonly error = signal<string | null>(null);

  protected copyPrompt(): void {
    const topicId = this.topicId();
    if (topicId === null) {
      return;
    }
    this.busy.set('Working…');
    this.error.set(null);
    this.draftsService.getImportPrompt(topicId).subscribe({
      next: ({ prompt, subtopics }) => {
        this.busy.set('');
        this.prompt.set('');
        if (!subtopics) {
          this.toastService.showSuccess('Every subtopic of this topic already has three questions.');
          return;
        }
        const copied = navigator.clipboard?.writeText(prompt) ?? Promise.reject(new Error('no clipboard'));
        copied.then(
          () => this.toastService.showSuccess(`Prompt for ${subtopics} subtopics copied.`),
          () => this.prompt.set(prompt),
        );
      },
      error: (error: unknown) => this.fail(error, 'Could not write the prompt.'),
    });
  }

  protected type(value: string): void {
    this.text.set(value);
    this.document.set(null);
  }

  protected readFile(event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) {
      return;
    }
    this.error.set(null);
    this.type('');
    const name = file.name.toLowerCase();
    if (name.endsWith('.xlsx')) {
      void this.readWorkbook(file);
    } else if (name.endsWith('.json')) {
      void file.text().then((content) => this.text.set(content));
    } else {
      this.document.set(file);
    }
  }

  /** A JSON array is previewed as it is; anything else goes to the AI. */
  protected check(): void {
    this.error.set(null);
    this.found.set([]);
    const document = this.document();
    const text = this.text().trim();
    const questions = document ? null : parseAnswer(text);
    if (questions) {
      this.found.set(questions.filter((each): each is BankQuestion => typeof each === 'object' && each !== null));
    } else if (!document && /^(\[|\{|```json)/.test(text)) {
      this.error.set('This is not a JSON array. Paste the whole answer, from [ to ].');
    } else if (this.topicId() === null) {
      this.error.set('Pick a role and a topic above first, so the AI knows where the questions belong.');
    } else {
      this.extract(this.topicId()!, document ?? new File([text], 'pasted.txt', { type: 'text/plain' }));
    }
  }

  /** One call per part of the document, so a long one does not time out. What was read before a failure stays. */
  private extract(topicId: number, file: File): void {
    this.busy.set('Reading the document…');
    this.draftsService
      .extractQuestions(topicId, file, 0)
      .pipe(
        mergeMap((first) =>
          from([of(first), range(1, first.parts - 1).pipe(concatMap((part) => this.draftsService.extractQuestions(topicId, file, part)))]),
        ),
        concatMap((results) => results),
        map((result, index) => ({ ...result, read: index + 1 })),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: ({ questions, parts, read }) => {
          this.found.update((found) => [...found, ...questions]);
          this.busy.set(read < parts ? `Read ${read} of ${parts} parts…` : '');
        },
        error: (error: unknown) => this.fail(error, 'The AI could not read the document.'),
        complete: () => {
          this.busy.set('');
          if (!this.found().length) {
            this.error.set('No questions were found in this document.');
          }
        },
      });
  }

  /** The reader is loaded only when an Excel file is picked. The rows are shown as JSON, to check before importing. */
  private async readWorkbook(file: File): Promise<void> {
    try {
      const { readSheet } = await import('read-excel-file/browser');
      const questions = questionsFromRows(await readSheet(file));
      if (!questions) {
        this.error.set('The first sheet needs the template columns: track, topic, subtopic, question and answer.');
      } else if (!questions.length) {
        this.error.set('The sheet has no questions apart from the examples.');
      } else {
        this.text.set(JSON.stringify(questions, null, 2));
      }
    } catch {
      this.error.set('This Excel file could not be read.');
    }
  }

  private fail(error: unknown, fallback: string): void {
    this.busy.set('');
    this.error.set(apiErrorMessage(error, fallback));
  }
}

/** The JSON array of an answer, with or without the ``` fence a chat puts around it; null when it is not one. */
export function parseAnswer(text: string): unknown[] | null {
  const body = text
    .trim()
    .replace(/^```[a-z]*\s*/i, '')
    .replace(/\s*```$/, '');
  try {
    const value: unknown = JSON.parse(body);
    return Array.isArray(value) ? value : null;
  } catch {
    return null;
  }
}
