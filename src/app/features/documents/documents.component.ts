import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { catchError, concatMap, from, of, tap } from 'rxjs';
import { StoredDocument } from '../../core/models/document.models';
import { apiErrorMessage } from '../../core/services/api-error';
import { DocumentsService, documentFileUrl } from '../../core/services/documents.service';
import { ToastService } from '../../core/services/toast.service';
import { ConfirmDialogComponent } from '../../shared/components/confirm-dialog/confirm-dialog.component';
import { ShellComponent } from '../../shared/components/shell/shell.component';
import { EmptyStateComponent } from '../../shared/ui/empty-state.component';
import { ErrorBannerComponent } from '../../shared/ui/error-banner.component';

const MAX_FILE_BYTES = 20 * 1024 * 1024;
const EXTENSIONS = ['.doc', '.docx', '.pdf', '.md', '.markdown', '.txt'];
interface Group {
  title: string;
  documents: StoredDocument[];
}

const OTHER = 'Other documents';
const NEW = 'Not grouped yet';
const ALREADY_KEPT = 'already kept';

/** One line per reason, naming every file it applies to. */
function problemLines(left: readonly { name: string; reason: string }[]): string[] {
  const byReason = new Map<string, string[]>();
  for (const each of left) {
    byReason.set(each.reason, [...(byReason.get(each.reason) ?? []), each.name]);
  }
  return [...byReason].map(([reason, names]) => {
    const list = names.join(', ');
    return reason === ALREADY_KEPT ? `${list} ${names.length === 1 ? 'is' : 'are'} already in your documents.` : `${list}: ${reason}`;
  });
}

/** Groups of the user's own roles, then other roles, then what fitted nothing, then what was added since. */
function grouped(documents: readonly StoredDocument[]): Group[] {
  if (!documents.some((document) => document.arranged)) {
    return documents.length ? [{ title: '', documents: [...documents] }] : [];
  }
  const groups = new Map<string, StoredDocument[]>();
  for (const document of documents) {
    const title = !document.arranged ? NEW : document.groupTopic ? `${document.groupRole} › ${document.groupTopic}` : OTHER;
    groups.set(title, [...(groups.get(title) ?? []), document]);
  }
  const rank = ({ title, documents }: Group) => (title === NEW ? 3 : title === OTHER ? 2 : documents[0].myRole ? 0 : 1);
  return (
    [...groups]
      .map(([title, list]) => ({ title, documents: list }))
      // The fuller groups first, so that the small ones end up side by side and fill their rows.
      .sort((a, b) => rank(a) - rank(b) || b.documents.length - a.documents.length || a.title.localeCompare(b.title))
  );
}

/** The user's own files: upload several, group them by role and topic, read them in a new tab. */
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
            ><span>Add files (.doc, .docx, .pdf, .md or .txt, up to 20 MB each)</span>
            <input type="file" multiple accept=".doc,.docx,.pdf,.md,.markdown,.txt" [disabled]="busy()" (change)="onFilesChosen($event)" />
          </label>
          <button type="button" class="btn btn-primary" [disabled]="!files().length || busy()" (click)="upload()">
            {{ busy() ? 'Uploading ' + progress() + ' of ' + files().length + '…' : 'Upload' }}
          </button>
          @if (savedMessage()) {
            <p class="saved" role="status">{{ savedMessage() }}</p>
          }
          @for (problem of problems(); track $index) {
            <p class="load-error" role="alert">{{ problem }}</p>
          }
        </div>

        @if (error()) {
          <app-error-banner [message]="error()" [retryable]="true" (retry)="load()" />
        } @else if (documents()) {
          @if (documents()!.length) {
            <div class="toolbar">
              <button type="button" class="btn" [disabled]="arranging() || busy()" (click)="rearrange()">
                {{ arranging() ? 'Rearranging…' : 'Rearrange' }}
              </button>
              <span class="text-muted">{{ documents()!.length }} {{ documents()!.length === 1 ? 'file' : 'files' }}</span>
            </div>
          } @else {
            <app-empty-state><p>No documents yet. Add your first file above.</p></app-empty-state>
          }
          <div class="groups">
            @for (group of groups(); track group.title) {
              <section class="card group" [style.--count]="group.documents.length" [style.--across]="across(group.documents.length)">
                @if (group.title) {
                  <header>
                    <h2>{{ group.title }}</h2>
                    <span class="badge">{{ group.documents.length }}</span>
                  </header>
                }
                <ul>
                  @for (document of group.documents; track document.id) {
                    <li>
                      <span class="file">
                        <a class="open" [href]="openUrl(document)" target="_blank" rel="noopener">{{ document.fileName }}</a>
                        <span class="text-muted">{{ size(document.sizeBytes) }} · {{ document.uploadedAt | date: 'mediumDate' }}</span>
                      </span>
                      <a
                        class="icon-btn"
                        title="Download"
                        [href]="fileUrl(document.id)"
                        [attr.aria-label]="'Download ' + document.fileName"
                      >
                        <svg
                          viewBox="0 0 24 24"
                          width="16"
                          height="16"
                          fill="none"
                          stroke="currentColor"
                          stroke-width="2"
                          stroke-linecap="round"
                          stroke-linejoin="round"
                          aria-hidden="true"
                          focusable="false"
                        >
                          <path d="M12 3v12m0 0 5-5m-5 5-5-5M4 21h16" />
                        </svg>
                      </a>
                      <button
                        type="button"
                        class="icon-btn delete-btn"
                        title="Delete"
                        [attr.aria-label]="'Delete ' + document.fileName"
                        (click)="toDelete.set(document)"
                      >
                        <svg
                          viewBox="0 0 24 24"
                          width="16"
                          height="16"
                          fill="none"
                          stroke="currentColor"
                          stroke-width="2"
                          stroke-linecap="round"
                          stroke-linejoin="round"
                          aria-hidden="true"
                          focusable="false"
                        >
                          <path d="M3 6h18M8 6V4h8v2m-9 0 1 14h8l1-14M10 11v6M14 11v6" />
                        </svg>
                      </button>
                    </li>
                  }
                </ul>
              </section>
            }
          </div>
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
      /* Only as wide as its content, with the button right beside the file box. */
      .upload {
        display: flex;
        flex-wrap: wrap;
        align-items: flex-end;
        gap: 0 12px;
        width: fit-content;
        max-width: 100%;
        padding: 14px 18px;
        margin-bottom: 14px;
      }
      .upload .field {
        flex: 0 1 auto;
        width: 420px;
        max-width: 100%;
        margin: 0;
      }
      /* A message takes its own line without widening the card. */
      .upload .saved,
      .upload .load-error {
        flex-basis: 100%;
        width: 0;
        margin: 8px 0 0;
      }
      .saved {
        color: var(--positive);
        font-weight: 600;
      }
      .toolbar {
        display: flex;
        align-items: center;
        gap: 12px;
        margin-bottom: 10px;
      }
      /* Each group is as wide as its files need and then stretches, so no row is left half empty. */
      .groups {
        display: flex;
        flex-wrap: wrap;
        align-items: stretch;
        gap: 12px;
      }
      .group {
        flex: var(--count) 1 min(100%, calc(var(--across) * 300px));
        min-width: 0;
        padding: 12px 14px;
      }
      header {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 8px;
        margin-bottom: 8px;
      }
      h2 {
        margin: 0;
        font-size: var(--text-sm);
      }
      ul {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(min(100%, 260px), 1fr));
        gap: 8px;
        margin: 0;
        padding: 0;
        list-style: none;
      }
      li {
        position: relative;
        display: flex;
        align-items: center;
        gap: 4px;
        padding: 8px 6px 8px 10px;
        border: 1px solid var(--border);
        border-radius: 6px;
        background: var(--panel-raised);
      }
      li:hover {
        border-color: var(--primary);
      }
      .file {
        display: flex;
        flex: 1;
        flex-direction: column;
        gap: 2px;
        min-width: 0;
        overflow-wrap: anywhere;
      }
      .file .text-muted {
        font-size: var(--text-xs);
      }
      .open {
        color: var(--primary);
        font-size: var(--text-sm);
        font-weight: 600;
      }
      /* The whole row opens the file; its buttons stay above. */
      .open::after {
        content: '';
        position: absolute;
        inset: 0;
      }
      .icon-btn {
        position: relative;
        flex: none;
      }
    `,
  ],
})
export class DocumentsComponent {
  private readonly documentsService = inject(DocumentsService);
  private readonly toastService = inject(ToastService);

  protected readonly documents = signal<StoredDocument[] | null>(null);
  protected readonly error = signal<string | null>(null);
  /** Names the files that the last upload saved. */
  protected readonly savedMessage = signal<string | null>(null);
  /** Files left out or refused, one line each. */
  protected readonly problems = signal<string[]>([]);
  protected readonly files = signal<File[]>([]);
  protected readonly progress = signal(0);
  protected readonly busy = signal(false);
  protected readonly arranging = signal(false);
  protected readonly groups = computed(() => grouped(this.documents() ?? []));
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

  /** How many files a group asks to show side by side. */
  protected across(files: number): number {
    return Math.min(files, 4);
  }

  protected size(bytes: number): string {
    return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  }

  protected onFilesChosen(event: Event): void {
    this.fileInput = event.target as HTMLInputElement;
    const chosen = Array.from(this.fileInput.files ?? []);
    const left: { name: string; reason: string }[] = [];
    this.files.set(
      chosen.filter((file) => {
        if (!EXTENSIONS.some((extension) => file.name.toLowerCase().endsWith(extension))) {
          left.push({ name: file.name, reason: 'choose a .doc, .docx, .pdf, .md or .txt file.' });
        } else if (file.size > MAX_FILE_BYTES) {
          left.push({ name: file.name, reason: 'larger than 20 MB.' });
        } else {
          return true;
        }
        return false;
      }),
    );
    this.savedMessage.set(null);
    this.problems.set(problemLines(left));
  }

  /** One after another; a refused file is reported and the rest still go. */
  protected upload(): void {
    const files = this.files();
    if (!files.length) {
      return;
    }
    const saved: string[] = [];
    const refused: { name: string; reason: string }[] = [];
    this.busy.set(true);
    this.problems.set([]);
    this.savedMessage.set(null);
    from(files)
      .pipe(
        concatMap((file, index) => {
          this.progress.set(index + 1);
          return this.documentsService.uploadDocument(file).pipe(
            tap((document) => {
              saved.push(file.name);
              this.documents.update((documents) => [document, ...(documents ?? [])]);
            }),
            catchError((error: unknown) => {
              const duplicate = error instanceof HttpErrorResponse && error.status === 409;
              refused.push({ name: file.name, reason: duplicate ? ALREADY_KEPT : apiErrorMessage(error, 'Could not upload the file.') });
              return of(null);
            }),
          );
        }),
      )
      .subscribe({
        complete: () => {
          this.busy.set(false);
          this.problems.set(problemLines(refused).map((line) => `Not saved: ${line}`));
          this.files.set([]);
          if (this.fileInput) {
            this.fileInput.value = '';
          }
          if (saved.length) {
            this.savedMessage.set(`✓ ${saved.join(', ')} saved successfully.`);
          }
        },
      });
  }

  protected rearrange(): void {
    this.arranging.set(true);
    this.documentsService.rearrange().subscribe({
      next: (documents) => {
        this.arranging.set(false);
        this.documents.set(documents);
      },
      error: (error: unknown) => {
        this.arranging.set(false);
        this.toastService.showError(apiErrorMessage(error, 'Could not rearrange the documents.'));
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
