import { AnswerCheckComponent } from '../../shared/components/answer-check/answer-check.component';
import { Component, DestroyRef, computed, effect, inject, input, numberAttribute, signal, untracked } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { StudyItem, difficultyLabel } from '../../core/models/item.models';
import { PracticeAttempt, PracticeResult } from '../../core/models/practice.models';
import { apiErrorMessage } from '../../core/services/api-error';
import { ItemsService } from '../../core/services/items.service';
import { PracticeService } from '../../core/services/practice.service';
import { ToastService } from '../../core/services/toast.service';
import { ChoiceListComponent } from '../../shared/components/choice-list/choice-list.component';
import { RichContentComponent } from '../../shared/components/rich-content/rich-content.component';
import { ShellComponent } from '../../shared/components/shell/shell.component';
import { bodyBeyondTitle } from '../../shared/question-body';
import { ErrorBannerComponent } from '../../shared/ui/error-banner.component';
import { CopyButtonComponent } from '../../shared/ui/copy-button.component';
import { ListenButtonComponent } from '../../shared/ui/listen-button.component';

export const SECONDS_PER_QUESTION = 120;

const RESULTS: readonly { value: PracticeResult; label: string }[] = [
  { value: 'CORRECT', label: 'I got it' },
  { value: 'PARTLY', label: 'Partly' },
  { value: 'WRONG', label: 'I did not' },
];

/** What the browser remembers so that a reload does not lose an interview. */
interface Progress {
  reviewing: boolean;
  index: number;
  notes: Record<number, string>;
  picks: Record<number, number>;
}

/**
 * A mock interview over a practice test: every question is asked once with no answer shown, then all of them are
 * reviewed against the model answers. Multiple choice is marked from the pick, the rest by the learner.
 */
@Component({
  selector: 'app-interview',
  imports: [
    AnswerCheckComponent,
    ChoiceListComponent,
    ErrorBannerComponent,
    CopyButtonComponent,
    ListenButtonComponent,
    ShellComponent,
    RouterLink,
    RichContentComponent,
  ],
  templateUrl: './interview.component.html',
  styleUrl: './practice-attempt.component.scss',
})
export class InterviewComponent {
  private readonly practiceService = inject(PracticeService);
  private readonly itemsService = inject(ItemsService);
  private readonly toastService = inject(ToastService);
  private readonly router = inject(Router);

  /** Route parameter :id (the test). */
  readonly id = input.required({ transform: numberAttribute });

  protected readonly results = RESULTS;
  protected readonly difficultyLabel = difficultyLabel;
  protected readonly attempt = signal<PracticeAttempt | null>(null);
  protected readonly progress = signal<Progress>({ reviewing: false, index: 0, notes: {}, picks: {} });
  protected readonly item = signal<StudyItem | null>(null);
  protected readonly secondsLeft = signal(SECONDS_PER_QUESTION);
  protected readonly loadError = signal<string | null>(null);
  protected readonly saving = signal(false);

  protected readonly question = computed(() => this.attempt()?.questions[this.progress().index] ?? null);
  protected readonly body = computed(() => bodyBeyondTitle(this.item()));
  protected readonly last = computed(() => this.progress().index + 1 >= (this.attempt()?.questions.length ?? 0));
  protected readonly clock = computed(() => `${Math.floor(this.secondsLeft() / 60)}:${String(this.secondsLeft() % 60).padStart(2, '0')}`);
  private readonly itemId = computed(() => this.question()?.itemId ?? null);

  constructor() {
    const timer = setInterval(() => this.secondsLeft.update((left) => Math.max(0, left - 1)), 1000);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
    effect((onCleanup) => {
      const id = this.id();
      const request = this.practiceService.getAttempt(id).subscribe({
        next: (attempt) => {
          if (attempt.finishedAt) {
            void this.router.navigate(['/practice', attempt.id], { replaceUrl: true });
            return;
          }
          this.progress.set(restore(attempt.id) ?? untracked(this.progress));
          this.attempt.set(attempt);
        },
        error: (error: unknown) => this.loadError.set(apiErrorMessage(error, 'Could not load the interview.')),
      });
      onCleanup(() => request.unsubscribe());
    });
    effect((onCleanup) => {
      const itemId = this.itemId();
      this.item.set(null);
      this.secondsLeft.set(SECONDS_PER_QUESTION);
      if (itemId === null) {
        return;
      }
      const request = this.itemsService.getItem(itemId).subscribe({
        next: (item) => this.item.set(item),
        error: (error: unknown) => this.toastService.showError(apiErrorMessage(error, 'Could not load the question.')),
      });
      onCleanup(() => request.unsubscribe());
    });
  }

  protected note(itemId: number, text: string): void {
    this.update({ notes: { ...this.progress().notes, [itemId]: text } });
  }

  protected pick(itemId: number, option: number): void {
    this.update({ picks: { ...this.progress().picks, [itemId]: option } });
  }

  /** Leaves the question for good; after the last one the review starts at the first. */
  protected next(): void {
    const item = this.item();
    if (!item) {
      return;
    }
    const advance = () => this.update(this.last() ? { reviewing: true, index: 0 } : { index: this.progress().index + 1 });
    if (!item.choices?.length) {
      advance();
      return;
    }
    this.save(this.progress().picks[item.id] === item.correctOption ? 'CORRECT' : 'WRONG', advance);
  }

  protected mark(result: PracticeResult): void {
    this.save(result, () => {
      if (!this.last()) {
        this.show(this.progress().index + 1);
      }
    });
  }

  protected show(index: number): void {
    if (this.attempt()?.questions[index]) {
      this.update({ index });
    }
  }

  protected finish(): void {
    this.practiceService.finishAttempt(this.id()).subscribe({
      next: () => {
        sessionStorage.removeItem(storageKey(this.id()));
        void this.router.navigate(['/practice', this.id()]);
      },
      error: (error: unknown) => this.toastService.showError(apiErrorMessage(error, 'Could not finish the interview.')),
    });
  }

  private save(result: PracticeResult, then: () => void): void {
    const question = this.question();
    if (!question || this.saving()) {
      return;
    }
    this.saving.set(true);
    this.practiceService.markAnswer(this.id(), question.itemId, result).subscribe({
      next: (attempt) => {
        this.saving.set(false);
        this.attempt.set(attempt);
        then();
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.toastService.showError(apiErrorMessage(error, 'Could not save your answer.'));
      },
    });
  }

  private update(change: Partial<Progress>): void {
    this.progress.update((current) => ({ ...current, ...change }));
    sessionStorage.setItem(storageKey(this.id()), JSON.stringify(this.progress()));
  }
}

function storageKey(attemptId: number): string {
  return `study-track.interview.${attemptId}`;
}

function restore(attemptId: number): Progress | null {
  try {
    return JSON.parse(sessionStorage.getItem(storageKey(attemptId)) ?? 'null') as Progress | null;
  } catch {
    return null;
  }
}
