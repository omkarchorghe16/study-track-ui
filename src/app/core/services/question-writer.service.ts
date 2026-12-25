import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { EMPTY, Observable, catchError, concatMap, expand, from, map, mergeMap, of, takeWhile, tap, toArray } from 'rxjs';
import { apiErrorMessage } from './api-error';
import { CatalogDraftsService } from './catalog-drafts.service';
import { ToastService } from './toast.service';

export interface WriteTarget {
  catalogSubtopicId: number;
  path: string;
}

export interface WriteJob {
  /** The subtopic, topic or role asked for. */
  label: string;
  /** The subtopic being written; null while missing subtopics are looked for. */
  current: number | null;
  stopping: boolean;
  done: number;
  total: number;
  added: number;
  newSubtopics: number;
  failures: string[];
  /** How many questions were asked for, when a number was. */
  wanted?: number;
}

const PER_CALL = 20;

/**
 * Has the AI add questions, one subtopic at a time. It carries on while the admin is on another page. The job is
 * only there while it runs; how it ended is a short message.
 */
@Injectable({ providedIn: 'root' })
export class QuestionWriterService {
  private readonly draftsService = inject(CatalogDraftsService);
  private readonly toastService = inject(ToastService);

  readonly job = signal<WriteJob | null>(null);
  /** Goes up whenever something was added, so lists on screen can reload. */
  readonly written = signal(0);

  /** Writes questions for these subtopics. Does nothing while another job runs. */
  start(label: string, targets: WriteTarget[]): void {
    this.run(label, of(targets));
  }

  /** For whole topics: first adds the subtopics each one is missing, then writes questions for all of them. */
  writeTopics(label: string, topics: { id: number; name: string }[]): void {
    this.run(
      label,
      from(topics).pipe(
        concatMap((topic) => this.targetsOf(topic)),
        toArray(),
        map((lists) => lists.flat()),
      ),
    );
  }

  /** Writes up to `wanted` questions for one subtopic, at most 20 a call, until the AI has no more new ones. */
  startCounted(label: string, target: WriteTarget, wanted: number): void {
    if (this.job()) {
      return;
    }
    this.job.set({
      label,
      current: target.catalogSubtopicId,
      stopping: false,
      done: 0,
      total: 0,
      added: 0,
      newSubtopics: 0,
      failures: [],
      wanted,
    });
    const ask = () => this.draftsService.generateDrafts(target.catalogSubtopicId, Math.min(PER_CALL, wanted - this.job()!.added));
    ask()
      .pipe(
        expand((questions) => (questions.length && this.job()!.added < wanted && !this.job()!.stopping ? ask() : EMPTY)),
        // After expand, so that it sees every answer and counts it before the next one is asked for.
        tap((questions) => {
          this.change({ added: this.job()!.added + questions.length });
          this.written.update((count) => count + 1);
        }),
      )
      .subscribe({
        error: (error: unknown) => {
          this.change({ failures: [`${target.path}: ${apiErrorMessage(error, 'Could not write questions.')}`] });
          this.finish();
        },
        complete: () => this.finish(),
      });
  }

  stop(): void {
    this.change({ stopping: true });
  }

  private run(label: string, targets: Observable<WriteTarget[]>): void {
    if (this.job()) {
      return;
    }
    this.job.set({ label, current: null, stopping: false, done: 0, total: 0, added: 0, newSubtopics: 0, failures: [] });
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
        error: (error: unknown) => {
          this.job.set(null);
          this.toastService.showError(apiErrorMessage(error, 'Could not read the subtopics.'));
        },
        complete: () => this.finish(),
      });
  }

  private finish(): void {
    const { label, added, newSubtopics, failures } = this.job()!;
    this.job.set(null);
    const waiting = newSubtopics ? ` ${newSubtopics} new ${newSubtopics === 1 ? 'subtopic waits' : 'subtopics wait'} for approval.` : '';
    const questions = added === 1 ? 'question waits' : 'questions wait';
    this.toastService.showSuccess(`${label}: ${added} new ${questions} for approval.${waiting}`);
    if (failures.length) {
      const more = failures.length > 1 ? ` (and ${failures.length - 1} more)` : '';
      this.toastService.showError(failures[0] + more);
    }
  }

  /** If looking for missing subtopics fails, the existing ones still get questions. */
  private targetsOf(topic: { id: number; name: string }): Observable<WriteTarget[]> {
    if (this.job()?.stopping) {
      return of([]);
    }
    return this.draftsService.addMissingSubtopics(topic.id).pipe(
      tap((names) => {
        this.change({ newSubtopics: this.job()!.newSubtopics + names.length });
        this.written.update((count) => count + 1);
      }),
      catchError((error: unknown) => {
        const failure = `${topic.name}: ${apiErrorMessage(error, 'Could not look for missing subtopics.')}`;
        this.change({ failures: [...this.job()!.failures, failure] });
        return of([]);
      }),
      concatMap(() => this.draftsService.listCoverage(topic.id)),
    );
  }

  private write(target: WriteTarget) {
    if (this.job()?.stopping) {
      return EMPTY;
    }
    this.change({ current: target.catalogSubtopicId });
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
