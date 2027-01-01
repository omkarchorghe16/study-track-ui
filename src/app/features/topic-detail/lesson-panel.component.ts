import { DatePipe } from '@angular/common';
import { Component, DestroyRef, effect, inject, input, signal, untracked } from '@angular/core';
import { EMPTY, Observable, Subscription, expand, switchMap, timer } from 'rxjs';
import { Lesson, LessonStatus } from '../../core/models/lesson.models';
import { AdminAccessService } from '../../core/services/admin-access.service';
import { apiErrorMessage } from '../../core/services/api-error';
import { LessonsService } from '../../core/services/lessons.service';
import { ErrorBannerComponent } from '../../shared/ui/error-banner.component';
import { CopyButtonComponent } from '../../shared/ui/copy-button.component';
import { ListenButtonComponent } from '../../shared/ui/listen-button.component';
import { LessonViewComponent } from './lesson-view.component';

/** Pause between two looks at a lesson that is being written. */
export const POLL_MS = 3000;

/**
 * What to read, or listen to, about a topic or subtopic before its questions. A saved lesson shows at once; the AI is
 * asked only by the button, and an admin can have a saved lesson written again. The server writes it in the background,
 * so it goes on when this page is left; coming back shows the lesson, or waits for it again.
 */
@Component({
  selector: 'app-lesson-panel',
  imports: [DatePipe, ErrorBannerComponent, LessonViewComponent, CopyButtonComponent, ListenButtonComponent],
  templateUrl: './lesson-panel.component.html',
  styles: `
    .actions-row {
      margin-bottom: var(--space-2);
    }
    /* While it is read, its controls stay in view. */
    .actions-row:has(app-listen-button.active) {
      position: sticky;
      top: calc(var(--sticky-top) - var(--space-1));
      z-index: 2;
      padding: var(--space-1) 0;
      background: var(--panel);
    }
    /* On a wide window the words scroll under their buttons. */
    @media (min-width: 821px) {
      :host {
        display: flex;
        flex: 1;
        flex-direction: column;
        min-height: 0;
      }
      .words {
        flex: 1;
        min-height: 0;
        margin: 0 calc(-1 * var(--space-4));
        padding: var(--space-3) var(--space-4);
        border-top: 1px solid var(--border);
        overflow: auto;
      }
    }
    .by {
      margin-right: auto;
      font-size: var(--text-xs);
    }
  `,
})
export class LessonPanelComponent {
  private readonly lessonsService = inject(LessonsService);
  protected readonly isAdmin = inject(AdminAccessService).isAdmin;

  readonly topicId = input.required<number>();
  /** Null for the topic as a whole. */
  readonly subtopicId = input.required<number | null>();
  /** What the lesson is about, for the buttons' labels. */
  readonly name = input.required<string>();

  protected readonly lesson = signal<Lesson | null>(null);
  protected readonly busy = signal<'loading' | 'writing' | null>(null);
  protected readonly loadError = signal<string | null>(null);
  protected readonly writeError = signal<string | null>(null);
  private request?: Subscription;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.request?.unsubscribe());
    effect(() => {
      this.topicId();
      this.subtopicId();
      untracked(() => this.load());
    });
  }

  protected load(): void {
    this.lesson.set(null);
    this.busy.set('loading');
    this.follow(this.lessonsService.getLesson(this.topicId(), this.subtopicId()), (error) =>
      this.loadError.set(apiErrorMessage(error, 'Could not load the explanation.')),
    );
  }

  /** The one AI call. A saved lesson stays on screen until the new one is there. */
  protected write(rewrite: boolean): void {
    this.busy.set('writing');
    this.follow(this.lessonsService.startLesson(this.topicId(), this.subtopicId(), rewrite), (error) =>
      this.writeError.set(apiErrorMessage(error, 'Could not write the explanation.')),
    );
  }

  /** Shows the first answer and, while the server is writing, looks again until it has finished. */
  private follow(first: Observable<LessonStatus>, failed: (error: unknown) => void): void {
    const topicId = this.topicId();
    const subtopicId = this.subtopicId();
    this.request?.unsubscribe();
    this.loadError.set(null);
    this.writeError.set(null);
    this.request = first
      .pipe(
        expand((status) =>
          status.state === 'WRITING' ? timer(POLL_MS).pipe(switchMap(() => this.lessonsService.getLesson(topicId, subtopicId))) : EMPTY,
        ),
      )
      .subscribe({
        next: (status) => this.show(status),
        error: (error: unknown) => {
          this.busy.set(null);
          failed(error);
        },
      });
  }

  private show(status: LessonStatus): void {
    const lesson = status.lesson ?? null;
    // The same lesson is left alone, so that asking again does not redraw what is being read.
    if (lesson?.updatedAt !== this.lesson()?.updatedAt) {
      this.lesson.set(lesson);
    }
    this.busy.set(status.state === 'WRITING' ? 'writing' : null);
    if (status.state === 'FAILED') {
      const problem = status.problem?.replace(/\.$/, '');
      this.writeError.set(`Could not write the explanation.${problem ? ` ${problem}.` : ''}`);
    }
  }
}
