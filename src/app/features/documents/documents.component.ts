import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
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
const NO_TOPIC = 'No topic found';
const SHOWN_ROLES = 3;

interface TopicGroup {
  name: string;
  roles: string;
  documents: StoredDocument[];
}

/** A file appears under each of its topics; files with none come last. */
function groupByTopic(documents: readonly StoredDocument[]): TopicGroup[] {
  const groups = new Map<string, TopicGroup>();
  for (const document of documents) {
    const topics = document.topics.length ? document.topics : [{ name: NO_TOPIC, roles: [] as string[] }];
    for (const topic of topics) {
      let group = groups.get(topic.name);
      if (!group) {
        const more = topic.roles.length - SHOWN_ROLES;
        const roles = topic.roles.slice(0, SHOWN_ROLES).join(', ') + (more > 0 ? ` and ${more} more` : '');
        group = { name: topic.name, roles, documents: [] };
        groups.set(topic.name, group);
      }
      group.documents.push(document);
    }
  }
  return [...groups.values()].sort((a, b) => Number(a.name === NO_TOPIC) - Number(b.name === NO_TOPIC) || a.name.localeCompare(b.name));
}

/** The user's own files: upload, see them by topic, read them in a new tab. */
@Component({
  selector: 'app-documents',
  standalone: true,
  imports: [ConfirmDialogComponent, DatePipe, EmptyStateComponent, ErrorBannerComponent, ShellComponent],
  template: `
    <app-shell>
      <section class="page-shell documents">
        <header class="page-header">
          <div>
            <h1>Documents</h1>
            <p>Your own files, grouped by the topics found in their names and headings.</p>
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
          @for (group of groups(); track group.name) {
            <section class="card group">
              <h2>{{ group.name }}</h2>
              @if (group.roles) {
                <p class="text-muted">{{ group.roles }}</p>
              }
              <ul>
                @for (document of group.documents; track document.id) {
                  <li>
                    <div>
                      <a [href]="openUrl(document)" target="_blank" rel="noopener">{{ document.fileName }}</a>
                      <span class="text-muted">
                        {{ size(document.sizeBytes) }} · added {{ document.uploadedAt | date: 'mediumDate' }}
                      </span>
                    </div>
                    <span class="actions-row">
                      <a class="btn btn-small" [href]="fileUrl(document.id)" [attr.aria-label]="'Download ' + document.fileName"
                        >Download</a
                      >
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
            </section>
          } @empty {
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
      .documents {
        max-width: var(--reading-width, 860px);
        margin: 0 auto;
      }
      .upload,
      .group {
        padding: 18px;
        margin-bottom: 12px;
      }
      .group h2,
      .group p {
        margin: 0 0 6px;
      }
      ul {
        margin: 0;
        padding: 0;
        list-style: none;
      }
      li {
        display: flex;
        flex-wrap: wrap;
        justify-content: space-between;
        gap: 8px;
        padding: 10px 0;
        border-top: 1px solid var(--border);
        overflow-wrap: anywhere;
      }
      li .text-muted {
        display: block;
        font-size: var(--text-xs);
      }
      li a:not(.btn) {
        color: var(--primary);
        font-weight: 600;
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
  protected readonly groups = computed(() => groupByTopic(this.documents() ?? []));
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
        const topics = saved.topics.map((topic) => topic.name).join(', ');
        this.toastService.showSuccess(topics ? `Saved under ${topics}.` : 'Saved. No topic was found in its headings.');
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
