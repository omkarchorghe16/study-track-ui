import { DatePipe } from '@angular/common';
import { Component, DestroyRef, effect, inject, input, signal, untracked } from '@angular/core';
import { Subscription } from 'rxjs';
import { Lesson } from '../../core/models/lesson.models';
import { AdminAccessService } from '../../core/services/admin-access.service';
import { apiErrorMessage } from '../../core/services/api-error';
import { LessonsService } from '../../core/services/lessons.service';
import { ErrorBannerComponent } from '../../shared/ui/error-banner.component';
import { LessonViewComponent } from './lesson-view.component';

/**
 * What to read about a topic or subtopic before its questions. A saved lesson shows at once; the AI is asked only by
 * the button, and an admin can have a saved lesson written again.
 */
@Component({
  selector: 'app-lesson-panel',
  imports: [DatePipe, ErrorBannerComponent, LessonViewComponent],
  templateUrl: './lesson-panel.component.html',
  styles: `
    .actions-row {
      margin-bottom: var(--space-4);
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
  /** What the lesson is about, for the button's label. */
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
    this.start('loading');
    this.request = this.lessonsService.getLesson(this.topicId(), this.subtopicId()).subscribe({
      next: (saved) => this.finish(saved),
      error: (error: unknown) => {
        this.busy.set(null);
        this.loadError.set(apiErrorMessage(error, 'Could not load the explanation.'));
      },
    });
  }

  /** The one AI call. A saved lesson stays on screen until the new one is there. */
  protected write(rewrite: boolean): void {
    this.start('writing');
    this.request = this.lessonsService.findOrCreateLesson(this.topicId(), this.subtopicId(), rewrite).subscribe({
      next: (written) => this.finish(written),
      error: (error: unknown) => {
        this.busy.set(null);
        this.writeError.set(apiErrorMessage(error, 'Could not write the explanation.'));
      },
    });
  }

  /** Only ends the wait: the server may still finish and save the answer. */
  protected stop(): void {
    this.request?.unsubscribe();
    this.busy.set(null);
  }

  private start(what: 'loading' | 'writing'): void {
    this.request?.unsubscribe();
    this.loadError.set(null);
    this.writeError.set(null);
    this.busy.set(what);
  }

  private finish(lesson: Lesson | null): void {
    this.lesson.set(lesson);
    this.busy.set(null);
  }
}
