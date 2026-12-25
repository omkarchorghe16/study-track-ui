import { DatePipe } from '@angular/common';
import { Component, inject, output, signal } from '@angular/core';
import { StudyGoal } from '../../core/models/stats.models';
import { apiErrorMessage } from '../../core/services/api-error';
import { StatsService } from '../../core/services/stats.service';
import { ToastService } from '../../core/services/toast.service';

/** A date to finish the questions by, and how many that makes a day. */
@Component({
  selector: 'app-study-goal',
  imports: [DatePipe],
  template: `
    <article class="card" aria-labelledby="goal-heading">
      <h2 id="goal-heading" class="eyebrow">Study goal</h2>
      @if (goal(); as current) {
        <p class="big">
          <strong>{{ current.questionsPerDay }}</strong> questions a day
        </p>
        <p class="text-muted">
          {{ current.questionsLeft }} left by {{ current.targetDate | date: 'mediumDate' }} · {{ current.daysLeft }} days to go
        </p>
      } @else {
        <p class="text-muted">Pick a date to finish your questions by, and see how many to do each day.</p>
      }
      <form (submit)="$event.preventDefault(); save(date.value)">
        <label class="field"><span>Target date</span><input #date type="date" [value]="goal()?.targetDate ?? ''" /></label>
        <button type="submit" class="btn btn-small btn-primary">Save</button>
        @if (goal()) {
          <button type="button" class="btn btn-small btn-danger" (click)="remove()">Remove</button>
        }
      </form>
    </article>
  `,
  styles: `
    :host {
      display: grid;
    }
    .card {
      padding: 18px 20px;
    }
    .big strong {
      font-size: var(--text-2xl);
    }
    p {
      margin: 6px 0;
      font-size: var(--text-md);
    }
    form {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-end;
      gap: 10px;
      margin-top: 10px;
    }
  `,
})
export class StudyGoalComponent {
  private readonly statsService = inject(StatsService);
  private readonly toastService = inject(ToastService);

  /** The goal was set or removed. */
  readonly changed = output<void>();
  protected readonly goal = signal<StudyGoal | null>(null);

  constructor() {
    this.statsService.getStudyGoal().subscribe({ next: (goal) => this.goal.set(goal), error: (error: unknown) => this.report(error) });
  }

  protected save(targetDate: string): void {
    if (!targetDate) {
      return;
    }
    this.statsService.setStudyGoal(targetDate).subscribe({
      next: (goal) => {
        this.goal.set(goal);
        this.changed.emit();
      },
      error: (error: unknown) => this.report(error),
    });
  }

  protected remove(): void {
    this.statsService.deleteStudyGoal().subscribe({
      next: () => {
        this.goal.set(null);
        this.changed.emit();
      },
      error: (error: unknown) => this.report(error),
    });
  }

  private report(error: unknown): void {
    this.toastService.showError(apiErrorMessage(error, 'Could not load your study goal.'));
  }
}
