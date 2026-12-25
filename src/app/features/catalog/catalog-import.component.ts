import { Component, inject, output, signal } from '@angular/core';
import { CatalogImportResult } from '../../core/models/catalog.models';
import { apiErrorMessage } from '../../core/services/api-error';
import { CATALOG_TEMPLATE_URL, CatalogService } from '../../core/services/catalog.service';
import { ToastService } from '../../core/services/toast.service';

const MAX_FILE_BYTES = 20 * 1024 * 1024;

/** Admin-only panel: upload a catalog CSV and see what was added. */
@Component({
  selector: 'app-catalog-import',
  standalone: true,
  template: `
    <section class="card import-panel" aria-labelledby="catalog-import-heading">
      @if (result(); as summary) {
        <div class="done" role="status">
          <p>
            <b>Data imported successfully and approved.</b> {{ summary.rowsRead }} rows read: {{ summary.tracksAdded }} roles,
            {{ summary.topicsAdded }} topics, {{ summary.subtopicsAdded }} subtopics and {{ summary.questionsAdded }} questions added.
          </p>
          @if (summary.rejectedRowCount) {
            <p>
              {{ summary.rejectedRowCount }} rows were skipped{{
                summary.rejectedRows.length < summary.rejectedRowCount ? ' (first ' + summary.rejectedRows.length + ' shown)' : ''
              }}:
            </p>
            <ul>
              @for (row of summary.rejectedRows; track row) {
                <li>{{ row }}</li>
              }
            </ul>
          }
        </div>
      }
      <h2 id="catalog-import-heading">Import catalog from CSV</h2>
      <p class="text-muted">
        Download the sample file, replace its sample rows with yours and upload it. Everything in it is approved and visible at once.
        Importing adds what is missing and deletes nothing.
      </p>
      <p><a class="btn" [href]="templateUrl" download="catalog-template.csv">Download sample CSV</a></p>
      <ul class="columns">
        <li><code>track</code> (the role) and <code>topic</code>: needed on every row.</li>
        <li><code>subtopic_path</code>: <code>Collections &gt; HashMap</code> puts HashMap inside Collections. Needed for a question.</li>
        <li>
          <code>question</code>, <code>answer</code>, <code>difficulty</code> (EASY, MEDIUM or HARD): optional. An answer may have several
          lines, <code>- </code> lists and code between <code>&#96;&#96;&#96;</code> lines.
        </li>
      </ul>
      <label class="field"
        ><span>CSV file</span>
        <input
          type="file"
          accept=".csv,text/csv"
          (change)="onFileChosen($event)"
          [attr.aria-describedby]="error() ? 'catalog-import-error' : null"
        />
      </label>
      @if (error()) {
        <p id="catalog-import-error" class="load-error" role="alert">{{ error() }}</p>
      }
      <button type="button" class="btn btn-primary" [disabled]="!file() || busy()" (click)="upload()">
        {{ busy() ? 'Importing…' : 'Import' }}
      </button>
    </section>
  `,
  styles: [
    `
      .import-panel {
        padding: 18px;
        margin-top: 24px;
      }
      .import-panel h2 {
        margin: 0 0 6px;
      }
      .import-panel p {
        margin: 0 0 12px;
        font-size: var(--text-sm);
      }
      .columns {
        margin: 0 0 14px;
        padding-left: 18px;
        font-size: var(--text-sm);
        color: var(--muted);
      }
      .done {
        margin-bottom: 14px;
        padding: 12px 14px;
        border: 1px solid var(--positive);
        border-radius: var(--radius-sm);
        background: color-mix(in srgb, var(--positive) 10%, transparent);
      }
      .done ul {
        margin: 0;
        padding-left: 18px;
        font-size: var(--text-sm);
      }
    `,
  ],
})
export class CatalogImportComponent {
  private readonly catalogService = inject(CatalogService);
  private readonly toastService = inject(ToastService);

  /** Emitted after an import so the page can reload the catalog. */
  readonly imported = output<void>();

  protected readonly templateUrl = CATALOG_TEMPLATE_URL;
  protected readonly file = signal<File | null>(null);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly result = signal<CatalogImportResult | null>(null);

  protected onFileChosen(event: Event): void {
    const chosen = (event.target as HTMLInputElement).files?.item(0) ?? null;
    this.result.set(null);
    this.file.set(null);
    this.error.set(null);
    if (!chosen) {
      return;
    }
    if (!chosen.name.toLowerCase().endsWith('.csv')) {
      this.error.set('Choose a .csv file.');
    } else if (chosen.size > MAX_FILE_BYTES) {
      this.error.set('The file is larger than 20 MB. Split it into smaller files.');
    } else {
      this.file.set(chosen);
    }
  }

  protected upload(): void {
    const file = this.file();
    if (!file) {
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    this.catalogService.importCatalogCsv(file).subscribe({
      next: (result) => {
        this.busy.set(false);
        this.result.set(result);
        this.toastService.showSuccess('Data imported successfully.');
        this.imported.emit();
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.error.set(apiErrorMessage(error, 'Could not import the CSV.'));
      },
    });
  }
}
