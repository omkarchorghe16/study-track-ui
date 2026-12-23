import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { DailyReviewCount } from '../../core/models/stats.models';
import { apiErrorMessage } from '../../core/services/api-error';
import { StatsService } from '../../core/services/stats.service';
import { ErrorBannerComponent } from '../../shared/ui/error-banner.component';

const DAYS = 84;

/** Twelve weeks of flashcard reviews, one square a day, darker for more. */
@Component({
  selector: 'app-activity-calendar',
  standalone: true,
  imports: [ErrorBannerComponent, DatePipe],
  template: `
    <article class="card" aria-labelledby="calendar-heading">
      <h2 id="calendar-heading" class="eyebrow">Last 12 weeks</h2>
      @if (error()) {
        <app-error-banner [message]="error()" />
      } @else if (days(); as list) {
        <ol>
          @for (day of list; track day.date) {
            <li [class]="'level-' + level(day)" [title]="(day.date | date: 'mediumDate') + ': ' + day.reviewCount + ' reviews'"></li>
          }
        </ol>
        <p class="text-muted">
          {{ active() }} active {{ active() === 1 ? 'day' : 'days' }} · {{ total() }} flashcard {{ total() === 1 ? 'review' : 'reviews' }}
        </p>
      } @else {
        <p class="skeleton" role="status">Loading…</p>
      }
    </article>
  `,
  styles: [
    `
      :host {
        display: block;
        margin-top: 16px;
      }
      .card {
        padding: 18px;
      }
      p {
        margin: 10px 0 0;
        font-size: 0.8rem;
      }
      ol {
        display: grid;
        grid-template-rows: repeat(7, 14px);
        grid-auto-flow: column;
        grid-auto-columns: 14px;
        gap: 4px;
        list-style: none;
        margin: 12px 0 0;
        padding: 0;
        overflow: auto;
      }
      li {
        border-radius: 3px;
        background: var(--overlay-2);
      }
      .level-1 {
        background: color-mix(in srgb, var(--primary) 35%, transparent);
      }
      .level-2 {
        background: color-mix(in srgb, var(--primary) 65%, transparent);
      }
      .level-3 {
        background: var(--primary);
      }
    `,
  ],
})
export class ActivityCalendarComponent {
  protected readonly days = signal<DailyReviewCount[] | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly active = computed(() => this.days()?.filter((day) => day.reviewCount > 0).length ?? 0);
  protected readonly total = computed(() => this.days()?.reduce((sum, day) => sum + day.reviewCount, 0) ?? 0);

  constructor() {
    inject(StatsService)
      .listActivity(DAYS)
      .subscribe({
        next: (days) => this.days.set(days),
        error: (error: unknown) => this.error.set(apiErrorMessage(error, 'Could not load your activity.')),
      });
  }

  protected level(day: DailyReviewCount): number {
    return day.reviewCount === 0 ? 0 : day.reviewCount < 10 ? 1 : day.reviewCount < 25 ? 2 : 3;
  }
}
