import { bodyBeyondTitle } from '../../shared/question-body';
import { ChoiceListComponent } from '../../shared/components/choice-list/choice-list.component';
import { Component, DestroyRef, computed, effect, inject, input, numberAttribute, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { StudyItem, difficultyLabel } from '../../core/models/item.models';
import { PracticeAttempt, PracticeResult } from '../../core/models/practice.models';
import { apiErrorMessage } from '../../core/services/api-error';
import { ItemsService } from '../../core/services/items.service';
import { PracticeService } from '../../core/services/practice.service';
import { ToastService } from '../../core/services/toast.service';
import { RichContentComponent } from '../../shared/components/rich-content/rich-content.component';
import { ShellComponent } from '../../shared/components/shell/shell.component';
import { ErrorBannerComponent } from '../../shared/ui/error-banner.component';
import { CopyButtonComponent } from '../../shared/ui/copy-button.component';
import { ListenButtonComponent } from '../../shared/ui/listen-button.component';

const RESULTS: readonly { value: PracticeResult; label: string }[] = [
  { value: 'CORRECT', label: 'I got it' },
  { value: 'PARTLY', label: 'Partly' },
  { value: 'WRONG', label: 'I did not' },
];

/** A running practice test (answer, reveal, mark yourself) and, once finished, its result. */
@Component({
  selector: 'app-practice-attempt',
  standalone: true,
  imports: [
    ChoiceListComponent,
    ErrorBannerComponent,
    CopyButtonComponent,
    ListenButtonComponent,
    ShellComponent,
    RouterLink,
    RichContentComponent,
  ],
  templateUrl: './practice-attempt.component.html',
  styleUrl: './practice-attempt.component.scss',
})
export class PracticeAttemptComponent {
  private readonly practiceService = inject(PracticeService);
  private readonly itemsService = inject(ItemsService);
  private readonly toastService = inject(ToastService);

  /** Route parameter :id (the test). */
  readonly id = input.required({ transform: numberAttribute });

  protected readonly results = RESULTS;
  protected readonly difficultyLabel = difficultyLabel;
  protected readonly attempt = signal<PracticeAttempt | null>(null);
  protected readonly index = signal(0);
  protected readonly secondsLeft = signal<number | null>(null);
  protected readonly item = signal<StudyItem | null>(null);
  protected readonly revealed = signal(false);
  protected readonly body = computed(() => bodyBeyondTitle(this.item()));
  private readonly itemId = computed(() => (this.finished() ? null : (this.question()?.itemId ?? null)));
  protected readonly loadError = signal<string | null>(null);
  protected readonly saving = signal(false);

  protected readonly question = computed(() => this.attempt()?.questions[this.index()] ?? null);
  protected readonly finished = computed(() => !!this.attempt()?.finishedAt);
  protected readonly answered = computed(() => this.attempt()?.questions.filter((each) => each.result).length ?? 0);
  protected readonly clock = computed(() => {
    const seconds = this.secondsLeft();
    return seconds === null ? null : `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  });

  /** When the time is up, in this browser's clock. */
  private deadline: number | null = null;

  constructor() {
    const timer = setInterval(() => this.tick(), 1000);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
    effect((onCleanup) => {
      const id = this.id();
      untracked(() => {
        this.attempt.set(null);
        this.index.set(0);
      });
      const request = this.practiceService.getAttempt(id).subscribe({
        next: (attempt) => {
          this.deadline =
            attempt.secondsLeft === undefined || attempt.secondsLeft === null ? null : Date.now() + attempt.secondsLeft * 1000;
          this.show(attempt);
          this.index.set(
            Math.max(
              0,
              attempt.questions.findIndex((each) => !each.result),
            ),
          );
          this.tick();
        },
        error: (error: unknown) => this.loadError.set(apiErrorMessage(error, 'Could not load the test.')),
      });
      onCleanup(() => request.unsubscribe());
    });
    effect((onCleanup) => {
      const itemId = this.itemId();
      this.item.set(null);
      this.revealed.set(false);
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

  protected goTo(index: number): void {
    if (this.attempt()?.questions[index]) {
      this.index.set(index);
    }
  }

  /** A multiple choice pick is the mark; the learner reads the answer and moves on themself. */
  protected choose(right: boolean): void {
    this.revealed.set(true);
    this.mark(right ? 'CORRECT' : 'WRONG', false);
  }

  protected mark(result: PracticeResult, advance = true): void {
    const question = this.question();
    if (!question || this.saving()) {
      return;
    }
    this.saving.set(true);
    this.practiceService.markAnswer(this.id(), question.itemId, result).subscribe({
      next: (attempt) => {
        this.saving.set(false);
        this.show(attempt);
        if (advance) {
          this.goTo(this.index() + 1);
        }
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.toastService.showError(apiErrorMessage(error, 'Could not save your mark.'));
      },
    });
  }

  protected finish(): void {
    this.practiceService.finishAttempt(this.id()).subscribe({
      next: (attempt) => this.show(attempt),
      error: (error: unknown) => this.toastService.showError(apiErrorMessage(error, 'Could not finish the test.')),
    });
  }

  private show(attempt: PracticeAttempt): void {
    this.attempt.set(attempt);
    if (attempt.finishedAt) {
      this.deadline = null;
      this.secondsLeft.set(null);
    }
  }

  private tick(): void {
    if (this.deadline === null || this.finished()) {
      return;
    }
    const left = Math.max(0, Math.round((this.deadline - Date.now()) / 1000));
    this.secondsLeft.set(left);
    if (left === 0) {
      this.deadline = null;
      this.finish();
    }
  }
}
