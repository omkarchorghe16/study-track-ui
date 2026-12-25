import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { DailyReviewCount } from '../../core/models/stats.models';
import { apiErrorMessage } from '../../core/services/api-error';
import { StatsService } from '../../core/services/stats.service';
import { ErrorBannerComponent } from '../../shared/ui/error-banner.component';
import { studyHours } from '../../shared/util/study-hours';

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
        <div class="chart">
          <div class="months" aria-hidden="true">
            @for (month of months(); track $index) {
              <span>{{ month ? (month | date: 'MMM') : '' }}</span>
            }
          </div>
          <div class="weekdays" aria-hidden="true">
            @for (day of list.slice(0, 7); track day.date) {
              <span>{{ $even ? (day.date | date: 'EEE') : '' }}</span>
            }
          </div>
          <ol (mouseleave)="shown.set(null)">
            @for (day of list; track day.date) {
              <li
                tabindex="0"
                [class]="'level-' + level(day)"
                [attr.aria-label]="(day.date | date: 'mediumDate') + ': ' + describe(day)"
                (mouseenter)="show(day, $event)"
                (focus)="show(day, $event)"
                (blur)="shown.set(null)"
              ></li>
            }
          </ol>
          @if (shown(); as tip) {
            <span class="tooltip" aria-hidden="true" [class.end]="tip.end" [style.left.px]="tip.left" [style.top.px]="tip.top"
              >{{ tip.day.date | date: 'EEE d MMM y' }} · {{ describe(tip.day) }}</span
            >
          }
        </div>
        <p class="legend text-muted" aria-hidden="true">
          Each square is a day; a column is a week. Fewer reviews
          @for (step of [0, 1, 2, 3]; track step) {
            <span class="key" [class]="'level-' + step"></span>
          }
          more
        </p>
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
        display: grid;
      }
      .card {
        padding: 18px 20px;
      }
      p {
        margin: 10px 0 0;
        font-size: var(--text-sm);
      }
      .chart {
        position: relative;
        display: grid;
        grid-template-columns: auto 1fr;
        gap: 4px 8px;
        margin-top: 12px;
        font-size: var(--text-xs);
        color: var(--muted);
      }
      .months {
        grid-column: 2;
        display: grid;
        grid-auto-flow: column;
        grid-auto-columns: 14px;
        gap: 4px;
        white-space: nowrap;
      }
      .weekdays,
      ol {
        display: grid;
        grid-template-rows: repeat(7, 14px);
        gap: 4px;
      }
      .weekdays span {
        line-height: 14px;
      }
      ol {
        grid-auto-flow: column;
        grid-auto-columns: 14px;
        list-style: none;
        margin: 0;
        padding: 0;
      }
      .tooltip {
        position: absolute;
        z-index: 2;
        padding: 4px 8px;
        border: 1px solid var(--border);
        border-radius: 6px;
        background: var(--panel-raised);
        color: var(--text);
        white-space: nowrap;
        pointer-events: none;
        transform: translate(-20%, -130%);
      }
      .tooltip.end {
        transform: translate(-85%, -130%);
      }
      .legend {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 4px;
      }
      .key {
        width: 10px;
        height: 10px;
        border-radius: 3px;
        background: var(--overlay-2);
      }
      li {
        border-radius: 3px;
        background: var(--overlay-2);
      }
      .level-1,
      .key.level-1 {
        background: color-mix(in srgb, var(--primary) 35%, transparent);
      }
      .level-2,
      .key.level-2 {
        background: color-mix(in srgb, var(--primary) 65%, transparent);
      }
      .level-3,
      .key.level-3 {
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

  protected readonly shown = signal<{ day: DailyReviewCount; left: number; top: number; end: boolean } | null>(null);
  /** For each week, its first day when the month changes there, to name the month once. */
  protected readonly months = computed(() => {
    const weeks = (this.days() ?? []).filter((_, index) => index % 7 === 0);
    return weeks.map((day, index) => (index === 0 || day.date.slice(0, 7) !== weeks[index - 1].date.slice(0, 7) ? day.date : null));
  });

  protected describe(day: DailyReviewCount): string {
    return `${day.reviewCount} review${day.reviewCount === 1 ? '' : 's'}, ${studyHours(day.studySeconds)} studied`;
  }

  protected show(day: DailyReviewCount, event: Event): void {
    const square = event.target as HTMLElement;
    const width = square.offsetParent?.clientWidth ?? 0;
    this.shown.set({ day, left: square.offsetLeft, top: square.offsetTop, end: square.offsetLeft > width / 2 });
  }

  protected level(day: DailyReviewCount): number {
    return day.reviewCount === 0 ? 0 : day.reviewCount < 10 ? 1 : day.reviewCount < 25 ? 2 : 3;
  }
}
