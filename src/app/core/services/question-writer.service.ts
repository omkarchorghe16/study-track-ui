import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { EMPTY, Observable, catchError, concatMap, from, map, mergeMap, of, takeWhile, tap } from 'rxjs';
import { apiErrorMessage } from './api-error';
import { CatalogDraftsService } from './catalog-drafts.service';

export interface WriteTarget {
  catalogSubtopicId: number;
  path: string;
}

export interface WriteJob {
  /** The subtopic or topic asked for. */
  label: string;
  running: boolean;
  stopping: boolean;
  done: number;
  total: number;
  added: number;
  failures: string[];
}

/** Has the AI add questions, one subtopic at a time. It carries on while the admin is on another page. */
@Injectable({ providedIn: 'root' })
export class QuestionWriterService {
  private readonly draftsService = inject(CatalogDraftsService);

  readonly job = signal<WriteJob | null>(null);
  /** Goes up after each subtopic, so counts on screen can reload. */
  readonly written = signal(0);

  /** Does nothing while another job runs. */
  start(label: string, targets: Observable<WriteTarget[]>): void {
    if (this.job()?.running) {
      return;
    }
    this.job.set({ label, running: true, stopping: false, done: 0, total: 0, added: 0, failures: [] });
    targets
      .pipe(
        tap((list) => this.change({ total: list.length })),
        mergeMap((list) => from(list)),
        concatMap((target) => this.write(target)),
        // No point going on once AI is switched off (409) or the day's calls are used up (429).
        takeWhile((result) => !result.halt, true),
      )
      .subscribe({
        next: ({ added, failure }) => {
          const job = this.job()!;
          this.change({ done: job.done + 1, added: job.added + added, failures: failure ? [...job.failures, failure] : job.failures });
          this.written.update((count) => count + 1);
        },
        error: (error: unknown) => this.change({ running: false, failures: [apiErrorMessage(error, 'Could not read the subtopics.')] }),
        complete: () => this.change({ running: false }),
      });
  }

  stop(): void {
    this.change({ stopping: true });
  }

  private write(target: WriteTarget) {
    if (this.job()?.stopping) {
      return EMPTY;
    }
    return this.draftsService.generateDrafts(target.catalogSubtopicId).pipe(
      map((questions) => ({ added: questions.length, failure: null as string | null, halt: false })),
      catchError((error: unknown) =>
        of({
          added: 0,
          failure: `${target.path}: ${apiErrorMessage(error, 'Could not write questions.')}`,
          halt: error instanceof HttpErrorResponse && (error.status === 409 || error.status === 429),
        }),
      ),
    );
  }

  private change(part: Partial<WriteJob>): void {
    this.job.update((job) => job && { ...job, ...part });
  }
}
