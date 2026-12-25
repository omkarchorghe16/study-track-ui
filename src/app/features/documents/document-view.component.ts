import { Component, effect, inject, input, signal } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { DocumentView } from '../../core/models/document.models';
import { apiErrorMessage } from '../../core/services/api-error';
import { DocumentsService, documentFileUrl } from '../../core/services/documents.service';
import { RichContentComponent } from '../../shared/components/rich-content/rich-content.component';
import { ShellComponent } from '../../shared/components/shell/shell.component';
import { ErrorBannerComponent } from '../../shared/ui/error-banner.component';

/** Reads one document: a Word file with its formatting and pictures, Markdown and text as written. */
@Component({
  selector: 'app-document-view',
  standalone: true,
  imports: [ErrorBannerComponent, RichContentComponent, RouterLink, ShellComponent],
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
          <article class="card">
            @if (document.text !== null) {
              <pre>{{ document.text }}</pre>
            } @else if (document.fileType === 'PDF') {
              <p><a class="btn btn-primary" [href]="pdfUrl()">Open the PDF</a></p>
            } @else {
              <app-rich-content [html]="document.html" [allowInlineImages]="true" emptyText="This document is empty." />
            }
          </article>
        } @else {
          <p class="skeleton" role="status">Opening the document…</p>
        }
      </section>
    </app-shell>
  `,
  styles: [
    `
      .reading {
        max-width: var(--reading-width, 860px);
        margin: 0 auto;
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
      /* Word keeps code as indented lines, which HTML would otherwise close up. */
      app-rich-content {
        white-space: break-spaces;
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
  protected readonly error = signal<string | null>(null);

  constructor() {
    effect(() => {
      this.id();
      this.load();
    });
  }

  protected load(): void {
    this.error.set(null);
    this.documentsService.viewDocument(Number(this.id())).subscribe({
      next: (view) => {
        this.view.set(view);
        this.title.setTitle(`${view.fileName} · StudyTrack`);
      },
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
