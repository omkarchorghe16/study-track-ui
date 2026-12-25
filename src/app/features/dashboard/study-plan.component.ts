import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { StudyGoal, WeakArea } from '../../core/models/stats.models';
import { apiErrorMessage } from '../../core/services/api-error';
import { StatsService } from '../../core/services/stats.service';
import { ToastService } from '../../core/services/toast.service';

/** The dashboard's study goal (target date and questions per day) and weakest subtopics. */
@Component({
  selector: 'app-study-plan',
  standalone: true,
  imports: [RouterLink, DatePipe],
  template: `
    <div class="plan">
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
            <button type="button" class="btn btn-small" (click)="remove()">Remove</button>
          }
        </form>
      </article>

      <article class="card" aria-labelledby="weak-heading">
        <h2 id="weak-heading" class="eyebrow">Revise next</h2>
        @if (weakAreas(); as areas) {
          <ul>
            @for (area of areas; track area.subtopicId) {
              <li>
                <span
                  ><a [routerLink]="['/subtopics', area.subtopicId, 'study']">{{ area.subtopicName }}</a>
                  <small class="text-muted">{{ area.topicName }}</small></span
                >
                <span class="text-muted">{{ area.weakness }}% shaky</span>
              </li>
            } @empty {
              <li class="text-muted">Nothing stands out yet. Practice tests, flashcard ratings and “Still learning” marks fill this in.</li>
            }
          </ul>
        } @else {
          <p class="skeleton" role="status">Loading…</p>
        }
      </article>
    </div>
  `,
  styles: [
    `
      .plan {
        display: grid;
        gap: 16px;
        grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
        margin-top: 16px;
      }
      .card {
        padding: 18px;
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
      ul {
        list-style: none;
        margin: 8px 0 0;
        padding: 0;
      }
      li {
        display: flex;
        justify-content: space-between;
        gap: 12px;
        padding: 6px 0;
        font-size: var(--text-md);
      }
      li a {
        font-weight: 600;
        margin-right: 8px;
      }
      li a:hover {
        color: var(--accent);
      }
    `,
  ],
})
export class StudyPlanComponent {
  private readonly statsService = inject(StatsService);
  private readonly toastService = inject(ToastService);

  protected readonly goal = signal<StudyGoal | null>(null);
  protected readonly weakAreas = signal<WeakArea[] | null>(null);

  constructor() {
    this.statsService.getStudyGoal().subscribe({ next: (goal) => this.goal.set(goal), error: (error: unknown) => this.report(error) });
    this.statsService
      .listWeakAreas()
      .subscribe({ next: (areas) => this.weakAreas.set(areas), error: (error: unknown) => this.report(error) });
  }

  protected save(targetDate: string): void {
    if (!targetDate) {
      return;
    }
    this.statsService.setStudyGoal(targetDate).subscribe({
      next: (goal) => this.goal.set(goal),
      error: (error: unknown) => this.report(error),
    });
  }

  protected remove(): void {
    this.statsService.deleteStudyGoal().subscribe({ next: () => this.goal.set(null), error: (error: unknown) => this.report(error) });
  }

  private report(error: unknown): void {
    this.toastService.showError(apiErrorMessage(error, 'Could not load your study plan.'));
  }
}
