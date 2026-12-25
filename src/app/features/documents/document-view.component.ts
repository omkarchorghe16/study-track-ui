import { Component, effect, inject, input, signal } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { DocumentView } from '../../core/models/document.models';
import { apiErrorMessage } from '../../core/services/api-error';
import { DocumentsService, documentFileUrl } from '../../core/services/documents.service';
import { ShellComponent } from '../../shared/components/shell/shell.component';
import { ErrorBannerComponent } from '../../shared/ui/error-banner.component';
import { WordViewComponent } from './word-view.component';

/** Reads one document: a Word file laid out as written, Markdown and text as typed, a PDF in the browser. */
@Component({
  selector: 'app-document-view',
  standalone: true,
  imports: [ErrorBannerComponent, RouterLink, ShellComponent, WordViewComponent],
  template: `
    <app-shell>
      <section class="page-shell reading">
        @if (error()) {
          <app-error-banner [message]="error()" [retryable]="true" (retry)="load()" />
        } @else if (view(); as document) {
          <header class="page-header">
            <div>
              <h1>{{ document.fileName }}</h1>
              <p><a routerLink="/documents">All documents</a></p>
            </div>
            <a class="btn" [href]="fileUrl()">Download</a>
          </header>
          @if (document.fileType === 'DOCX') {
            @if (wordFile(); as file) {
              <app-word-view [file]="file" />
            } @else {
              <p class="skeleton" role="status">Opening the document…</p>
            }
          } @else if (document.fileType === 'PDF') {
            <p><a class="btn btn-primary" [href]="pdfUrl()">Open the PDF</a></p>
          } @else {
            <article class="card">
              <pre>{{ document.text }}</pre>
            </article>
          }
        } @else {
          <p class="skeleton" role="status">Opening the document…</p>
        }
      </section>
    </app-shell>
  `,
  styles: [
    `
      .reading {
        overflow-wrap: anywhere;
      }
      article {
        padding: 24px;
      }
      pre {
        margin: 0;
        font: inherit;
        font-size: var(--text-md);
        line-height: 1.7;
        white-space: pre-wrap;
      }
    `,
  ],
})
export class DocumentViewComponent {
  private readonly documentsService = inject(DocumentsService);
  private readonly title = inject(Title);

  /** The route parameter. */
  readonly id = input.required<string>();

  protected readonly view = signal<DocumentView | null>(null);
  protected readonly wordFile = signal<Blob | null>(null);
  protected readonly error = signal<string | null>(null);

  constructor() {
    effect(() => {
      this.id();
      this.load();
    });
  }

  protected load(): void {
    this.error.set(null);
    this.wordFile.set(null);
    this.documentsService.viewDocument(Number(this.id())).subscribe({
      next: (view) => {
        this.view.set(view);
        this.title.setTitle(`${view.fileName} · StudyTrack`);
        if (view.fileType === 'DOCX') {
          this.readWordFile();
        }
      },
      error: (error: unknown) => this.error.set(apiErrorMessage(error, 'Could not open the document.')),
    });
  }

  private readWordFile(): void {
    this.documentsService.readFile(Number(this.id())).subscribe({
      next: (file) => this.wordFile.set(file),
      error: (error: unknown) => this.error.set(apiErrorMessage(error, 'Could not open the document.')),
    });
  }

  protected fileUrl(): string {
    return documentFileUrl(Number(this.id()), true);
  }

  protected pdfUrl(): string {
    return documentFileUrl(Number(this.id()));
  }
}
