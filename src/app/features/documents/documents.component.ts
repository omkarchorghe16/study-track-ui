import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { StoredDocument } from '../../core/models/document.models';
import { apiErrorMessage } from '../../core/services/api-error';
import { DocumentsService, documentFileUrl } from '../../core/services/documents.service';
import { ToastService } from '../../core/services/toast.service';
import { ConfirmDialogComponent } from '../../shared/components/confirm-dialog/confirm-dialog.component';
import { ShellComponent } from '../../shared/components/shell/shell.component';
import { EmptyStateComponent } from '../../shared/ui/empty-state.component';
import { ErrorBannerComponent } from '../../shared/ui/error-banner.component';

const MAX_FILE_BYTES = 20 * 1024 * 1024;
const EXTENSIONS = ['.docx', '.pdf', '.md', '.markdown', '.txt'];
/** The user's own files: upload, one card each, read them in a new tab. */
@Component({
  selector: 'app-documents',
  standalone: true,
  imports: [ConfirmDialogComponent, DatePipe, EmptyStateComponent, ErrorBannerComponent, ShellComponent],
  template: `
    <app-shell>
      <section class="page-shell">
        <header class="page-header">
          <div>
            <h1>Documents</h1>
            <p>Your own files. Open one to read it in a new tab.</p>
          </div>
        </header>

        <div class="card upload">
          <label class="field"
            ><span>Add a file (.docx, .pdf, .md or .txt, up to 20 MB)</span>
            <input type="file" accept=".docx,.pdf,.md,.markdown,.txt" [disabled]="busy()" (change)="onFileChosen($event)" />
          </label>
          <button type="button" class="btn btn-primary" [disabled]="!file() || busy()" (click)="upload()">
            {{ busy() ? 'Uploading…' : 'Upload' }}
          </button>
          @if (uploadError()) {
            <p class="load-error" role="alert">{{ uploadError() }}</p>
          }
        </div>

        @if (error()) {
          <app-error-banner [message]="error()" [retryable]="true" (retry)="load()" />
        } @else if (documents()) {
          <ul class="files">
            @for (document of documents(); track document.id) {
              <li class="card">
                <span class="badge">{{ document.fileType }}</span>
                <a class="open" [href]="openUrl(document)" target="_blank" rel="noopener">{{ document.fileName }}</a>
                <span class="text-muted">{{ size(document.sizeBytes) }} · added {{ document.uploadedAt | date: 'mediumDate' }}</span>
                <span class="actions-row">
                  <a class="btn btn-small" [href]="fileUrl(document.id)" [attr.aria-label]="'Download ' + document.fileName">Download</a>
                  <button
                    type="button"
                    class="btn btn-small btn-danger"
                    [attr.aria-label]="'Delete ' + document.fileName"
                    (click)="toDelete.set(document)"
                  >
                    Delete
                  </button>
                </span>
              </li>
            }
          </ul>
          @if (!documents()!.length) {
            <app-empty-state><p>No documents yet. Add your first file above.</p></app-empty-state>
          }
        } @else {
          <p class="skeleton" role="status">Loading your documents…</p>
        }
      </section>
      <app-confirm-dialog
        [open]="toDelete() !== null"
        heading="Delete document?"
        [message]="'“' + (toDelete()?.fileName ?? '') + '” is removed from StudyTrack. The file on your computer stays.'"
        (cancelled)="toDelete.set(null)"
        (confirmed)="remove()"
      />
    </app-shell>
  `,
  styles: [
    `
      .upload {
        padding: 18px;
        margin-bottom: 16px;
      }
      .files {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
        gap: 12px;
        margin: 0;
        padding: 0;
        list-style: none;
      }
      li {
        position: relative;
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        gap: 8px;
        min-height: 180px;
        padding: 16px;
        overflow-wrap: anywhere;
      }
      li .text-muted {
        font-size: var(--text-xs);
      }
      .open {
        color: var(--primary);
        font-size: var(--text-md);
        font-weight: 600;
      }
      /* The whole card opens the file; its buttons stay above. */
      .open::after {
        content: '';
        position: absolute;
        inset: 0;
      }
      .actions-row {
        position: relative;
        margin-top: auto;
      }
    `,
  ],
})
export class DocumentsComponent {
  private readonly documentsService = inject(DocumentsService);
  private readonly toastService = inject(ToastService);

  protected readonly documents = signal<StoredDocument[] | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly uploadError = signal<string | null>(null);
  protected readonly file = signal<File | null>(null);
  protected readonly busy = signal(false);
  protected readonly toDelete = signal<StoredDocument | null>(null);
  private fileInput: HTMLInputElement | null = null;

  constructor() {
    this.load();
  }

  protected load(): void {
    this.error.set(null);
    this.documentsService.listDocuments().subscribe({
      next: (documents) => this.documents.set(documents),
      error: (error: unknown) => this.error.set(apiErrorMessage(error, 'Could not load your documents.')),
    });
  }

  /** A PDF is shown by the browser itself; the other kinds have a reading page. */
  protected openUrl(document: StoredDocument): string {
    return document.fileType === 'PDF' ? documentFileUrl(document.id) : `/documents/${document.id}`;
  }

  protected fileUrl(id: number): string {
    return documentFileUrl(id, true);
  }

  protected size(bytes: number): string {
    return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  }

  protected onFileChosen(event: Event): void {
    this.fileInput = event.target as HTMLInputElement;
    const chosen = this.fileInput.files?.item(0) ?? null;
    this.file.set(null);
    this.uploadError.set(null);
    if (!chosen) {
      return;
    }
    if (!EXTENSIONS.some((extension) => chosen.name.toLowerCase().endsWith(extension))) {
      this.uploadError.set('Choose a .docx, .pdf, .md or .txt file.');
    } else if (chosen.size > MAX_FILE_BYTES) {
      this.uploadError.set('The file is larger than 20 MB.');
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
    this.uploadError.set(null);
    this.documentsService.uploadDocument(file).subscribe({
      next: (saved) => {
        this.busy.set(false);
        this.file.set(null);
        if (this.fileInput) {
          this.fileInput.value = '';
        }
        this.documents.update((documents) => [saved, ...(documents ?? [])]);
        this.toastService.showSuccess(`${saved.fileName} saved.`);
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.uploadError.set(apiErrorMessage(error, 'Could not upload the file.'));
      },
    });
  }

  protected remove(): void {
    const document = this.toDelete();
    if (!document) {
      return;
    }
    this.toDelete.set(null);
    this.documentsService.deleteDocument(document.id).subscribe({
      next: () => this.documents.update((documents) => (documents ?? []).filter((each) => each.id !== document.id)),
      error: (error: unknown) => this.toastService.showError(apiErrorMessage(error, 'Could not delete the document.')),
    });
  }
}
