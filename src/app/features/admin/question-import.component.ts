import { Component, inject, input, output, signal } from '@angular/core';
import { BankImportResult } from '../../core/models/catalog-draft.models';
import { apiErrorMessage } from '../../core/services/api-error';
import { CatalogDraftsService } from '../../core/services/catalog-drafts.service';
import { ToastService } from '../../core/services/toast.service';
import { ErrorBannerComponent } from '../../shared/ui/error-banner.component';
import { questionsFromRows } from './question-sheet';

/** Copy a prompt into an AI chat, paste its JSON answer back, and publish the questions. */
@Component({
  selector: 'app-question-import',
  imports: [ErrorBannerComponent],
  template: `
    <section class="card import" aria-labelledby="import-heading">
      <h2 id="import-heading">Import from an AI chat or Excel</h2>
      <p class="text-muted">
        Either copy the prompt for the topic chosen above into an AI chat and paste its JSON answer here, or give the AI the Excel template
        and upload the filled file. Questions are published at once.
      </p>
      <div class="actions-row">
        <button type="button" class="btn" [disabled]="busy() || topicId() === null" (click)="copyPrompt()">Copy prompt</button>
        <a class="btn" href="question-template.xlsx" download>Download Excel template</a>
      </div>
      @if (prompt()) {
        <label class="field"><span>Prompt (copy it from here)</span><textarea readonly rows="8" [value]="prompt()"></textarea></label>
      }
      <label class="field"
        ><span>Answer (JSON)</span><textarea #box rows="8" [value]="text()" (input)="text.set(box.value)"></textarea>
      </label>
      <label class="field"
        ><span>Or choose a filled .xlsx or .json file</span><input type="file" accept=".xlsx,.json,.txt" (change)="readFile($event)"
      /></label>
      <button type="button" class="btn btn-primary" [disabled]="busy() || !text().trim()" (click)="send()">
        {{ busy() ? 'Working…' : 'Import questions' }}
      </button>
      @if (error()) {
        <app-error-banner [message]="error()" />
      }
      @if (result(); as done) {
        <p role="status">Added {{ done.added }} of {{ done.received }}; {{ done.duplicates }} were already there.</p>
        @if (done.rejected.length) {
          <ul class="form-error">
            @for (reason of done.rejected.slice(0, 20); track $index) {
              <li>{{ reason }}</li>
            }
          </ul>
        }
      }
    </section>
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

  readonly topicId = input.required<number | null>();
  readonly imported = output<void>();

  protected readonly text = signal('');
  /** Shown only when the browser would not let the app use the clipboard. */
  protected readonly prompt = signal('');
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly result = signal<BankImportResult | null>(null);

  protected copyPrompt(): void {
    const topicId = this.topicId();
    if (topicId === null) {
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    this.draftsService.getImportPrompt(topicId).subscribe({
      next: ({ prompt, subtopics }) => {
        this.busy.set(false);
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

  protected readFile(event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) {
      return;
    }
    this.error.set(null);
    if (!file.name.toLowerCase().endsWith('.xlsx')) {
      void file.text().then((content) => this.text.set(content));
      return;
    }
    this.text.set('');
    void this.readWorkbook(file);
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

  protected send(): void {
    this.error.set(null);
    this.result.set(null);
    const questions = parseAnswer(this.text());
    if (!questions) {
      this.error.set('This is not a JSON array. Paste the whole answer, from [ to ].');
      return;
    }
    this.busy.set(true);
    this.draftsService.importQuestions(questions).subscribe({
      next: (result) => {
        this.busy.set(false);
        this.result.set(result);
        if (!result.rejected.length) {
          this.text.set('');
        }
        this.imported.emit();
      },
      error: (error: unknown) => this.fail(error, 'Could not import.'),
    });
  }

  private fail(error: unknown, fallback: string): void {
    this.busy.set(false);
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
