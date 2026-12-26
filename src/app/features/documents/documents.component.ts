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
import { ALREADY_KEPT, RefusedFile, groupDocuments, problemLines } from './document-groups';

const MAX_FILE_BYTES = 20 * 1024 * 1024;
const EXTENSIONS = ['.doc', '.docx', '.pdf', '.md', '.markdown', '.txt'];
/** The user's own files: upload several, group them by role and topic, read them in a new tab. */
@Component({
  selector: 'app-documents',
  standalone: true,
  imports: [ConfirmDialogComponent, DatePipe, EmptyStateComponent, ErrorBannerComponent, ShellComponent],
  templateUrl: './documents.component.html',
  styleUrl: './documents.component.scss',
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
  protected readonly groups = computed(() => groupDocuments(this.documents() ?? []));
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
    const left: RefusedFile[] = [];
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
    const refused: RefusedFile[] = [];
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
