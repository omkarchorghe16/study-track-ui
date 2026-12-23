import { DatePipe } from '@angular/common';
import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { DIFFICULTIES, Difficulty } from '../../core/models/item.models';
import { PracticeAttempt } from '../../core/models/practice.models';
import { SubtopicNode } from '../../core/models/subtopic.models';
import { Topic } from '../../core/models/topic.models';
import { apiErrorMessage } from '../../core/services/api-error';
import { PracticeService } from '../../core/services/practice.service';
import { SubtopicsService } from '../../core/services/subtopics.service';
import { TopicsService } from '../../core/services/topics.service';
import { ShellComponent } from '../../shared/components/shell/shell.component';
import { ErrorBannerComponent } from '../../shared/ui/error-banner.component';
import { EmptyStateComponent } from '../../shared/ui/empty-state.component';

/** Choose what a practice test covers, start it, and look back at earlier ones. */
@Component({
  selector: 'app-practice',
  standalone: true,
  imports: [EmptyStateComponent, ErrorBannerComponent, ShellComponent, RouterLink, DatePipe],
  templateUrl: './practice.component.html',
  styleUrl: './practice.component.scss',
})
export class PracticeComponent {
  private readonly practiceService = inject(PracticeService);
  private readonly topicsService = inject(TopicsService);
  private readonly subtopicsService = inject(SubtopicsService);
  private readonly router = inject(Router);

  /** Query parameter ?topic= preselects a topic. */
  readonly topic = input<string | undefined>(undefined);

  protected readonly difficulties = DIFFICULTIES;
  protected readonly topics = signal<Topic[] | null>(null);
  protected readonly topicId = signal<number | null>(null);
  protected readonly subtopics = signal<SubtopicNode[]>([]);
  protected readonly chosen = signal<ReadonlySet<number>>(new Set());
  protected readonly difficulty = signal<Difficulty | ''>('');
  protected readonly count = signal(10);
  protected readonly minutes = signal(15);
  protected readonly history = signal<PracticeAttempt[]>([]);
  protected readonly starting = signal(false);
  protected readonly error = signal<string | null>(null);
  /** Scores of the latest finished tests, oldest first. */
  protected readonly trend = computed(() =>
    this.history()
      .filter((each) => each.finishedAt)
      .slice(0, 10)
      .reverse(),
  );
  protected readonly withQuestions = computed(() => this.subtopics().filter((each) => each.totalItemCount > 0));

  constructor() {
    this.topicsService.listTopics().subscribe({
      next: (topics) => {
        const usable = topics.filter((each) => each.itemCount > 0);
        this.topics.set(usable);
        const wanted = usable.find((each) => each.id === Number(untracked(this.topic))) ?? usable[0];
        if (wanted) {
          this.topicId.set(wanted.id);
        }
      },
      error: (error: unknown) => this.error.set(apiErrorMessage(error, 'Could not load your topics.')),
    });
    this.practiceService.listAttempts().subscribe({
      next: (attempts) => this.history.set(attempts),
      error: (error: unknown) => this.error.set(apiErrorMessage(error, 'Could not load earlier tests.')),
    });
    effect((onCleanup) => {
      const topicId = this.topicId();
      if (topicId === null) {
        return;
      }
      untracked(() => {
        this.subtopics.set([]);
        this.chosen.set(new Set());
      });
      const request = this.subtopicsService.listSubtopicTree(topicId).subscribe({
        next: (tree) => this.subtopics.set(tree),
        error: (error: unknown) => this.error.set(apiErrorMessage(error, 'Could not load the subtopics.')),
      });
      onCleanup(() => request.unsubscribe());
    });
  }

  protected toggle(subtopicId: number): void {
    this.chosen.update((ids) => {
      const next = new Set(ids);
      if (!next.delete(subtopicId)) {
        next.add(subtopicId);
      }
      return next;
    });
  }

  /** A mock interview is the same test asked without answers and without a server time limit. */
  protected start(interview = false): void {
    const topicId = this.topicId();
    if (topicId === null || this.starting()) {
      return;
    }
    this.starting.set(true);
    this.error.set(null);
    this.practiceService
      .startAttempt({
        topicId,
        subtopicIds: [...this.chosen()],
        difficulty: this.difficulty() || undefined,
        count: this.count(),
        minutes: interview ? undefined : this.minutes() || undefined,
      })
      .subscribe({
        next: (attempt) => this.router.navigate([interview ? '/interview' : '/practice', attempt.id]),
        error: (error: unknown) => {
          this.starting.set(false);
          this.error.set(apiErrorMessage(error, 'Could not start the test.'));
        },
      });
  }
}
