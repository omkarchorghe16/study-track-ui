import { DatePipe } from '@angular/common';
import { Component, computed, input } from '@angular/core';
import { DailyReviewCount } from '../../core/models/stats.models';
import { studyHours } from '../../shared/util/study-hours';

/**
 * Reviews per day as a column chart (one series, so no legend). Each column is focusable and shows a
 * tooltip on hover or focus; the same numbers are available as a table.
 */
@Component({
  selector: 'app-activity-chart',
  standalone: true,
  imports: [DatePipe],
  template: `
    <div class="frame">
      <span class="y-title" aria-hidden="true">Reviews</span>
      <div class="y-ticks" aria-hidden="true">
        @for (tick of ticks(); track tick) {
          <span [style.bottom.%]="heightOf(tick)">{{ tick }}</span>
        }
      </div>
      <div class="plot" role="group" [attr.aria-label]="summary()">
        <ol class="columns">
          @for (day of days(); track day.date) {
            <li class="slot" tabindex="0" [attr.aria-label]="(day.date | date: 'EEE d MMM') + ': ' + describe(day)">
              @if (day.reviewCount) {
                <span class="column" [style.height.%]="heightOf(day.reviewCount)"></span>
              }
              <span class="tooltip" aria-hidden="true">{{ day.date | date: 'EEE d MMM y' }} · {{ describe(day) }}</span>
            </li>
          }
        </ol>
      </div>
    </div>
    <div class="axis" aria-hidden="true">
      <span>{{ days()[0]?.date | date: 'd MMM' }}</span>
      <span>{{ days()[middle()]?.date | date: 'd MMM' }}</span>
      <span>{{ days()[days().length - 1]?.date | date: 'd MMM' }}</span>
    </div>
    <p class="x-title" aria-hidden="true">Date</p>
    <details class="table-view">
      <summary>Show as table</summary>
      <table>
        <thead>
          <tr>
            <th scope="col">Day</th>
            <th scope="col">Reviews</th>
            <th scope="col">Studied</th>
          </tr>
        </thead>
        <tbody>
          @for (day of days(); track day.date) {
            <tr>
              <td>{{ day.date | date: 'EEE d MMM' }}</td>
              <td>{{ day.reviewCount }}</td>
              <td>{{ hours(day.studySeconds) }}</td>
            </tr>
          }
        </tbody>
      </table>
    </details>
  `,
  styles: [
    `
      :host {
        display: block;
      }
      .frame {
        display: grid;
        grid-template-columns: auto 28px 1fr;
        gap: 4px;
      }
      .y-title {
        writing-mode: vertical-rl;
        transform: rotate(180deg);
        text-align: center;
        color: var(--muted);
        font-size: var(--text-xs);
      }
      .y-ticks {
        position: relative;
        margin-top: 14px;
        color: var(--muted);
        font-size: var(--text-xs);
        text-align: right;
      }
      .y-ticks span {
        position: absolute;
        right: 0;
        transform: translateY(50%);
      }
      .plot {
        height: 140px;
        padding-top: 14px;
        border-bottom: 1px solid var(--border);
        border-left: 1px solid var(--border);
      }
      .columns {
        list-style: none;
        margin: 0;
        padding: 0;
        height: 100%;
        display: flex;
        align-items: flex-end;
        gap: 2px;
      }
      .slot {
        position: relative;
        flex: 1;
        height: 100%;
        display: flex;
        align-items: flex-end;
        justify-content: center;
        outline-offset: 1px;
      }
      .slot:hover,
      .slot:focus-visible {
        background: var(--overlay-1);
      }
      .column {
        width: 100%;
        max-width: 24px;
        min-height: 2px;
        border-radius: 4px 4px 0 0;
        background: var(--primary);
      }
      .tooltip {
        position: absolute;
        bottom: calc(100% + 6px);
        left: 50%;
        transform: translateX(-50%);
        z-index: 2;
        padding: 4px 8px;
        border: 1px solid var(--border);
        border-radius: 6px;
        background: var(--panel-raised);
        color: var(--text);
        font-size: var(--text-xs);
        white-space: nowrap;
        pointer-events: none;
        display: none;
      }
      .slot:hover .tooltip,
      .slot:focus-visible .tooltip {
        display: block;
      }
      .slot:nth-child(-n + 5) .tooltip {
        left: 0;
        transform: none;
      }
      .slot:nth-last-child(-n + 5) .tooltip {
        left: auto;
        right: 0;
        transform: none;
      }
      .axis {
        display: flex;
        justify-content: space-between;
        margin: 4px 0 0 46px;
        color: var(--muted);
        font-size: var(--text-xs);
      }
      .x-title {
        margin: 2px 0 0;
        text-align: center;
        color: var(--muted);
        font-size: var(--text-xs);
      }
      .table-view {
        margin-top: 10px;
        font-size: var(--text-xs);
        color: var(--muted);
      }
      .table-view summary {
        cursor: pointer;
      }
      .table-view table {
        margin-top: 6px;
      }
      .table-view td,
      .table-view th {
        padding: 4px 10px;
      }
    `,
  ],
})
export class ActivityChartComponent {
  readonly days = input.required<DailyReviewCount[]>();

  protected readonly maxCount = computed(() => Math.max(1, ...this.days().map((day) => day.reviewCount)));
  /** The top, the middle and nothing. */
  protected readonly ticks = computed(() => [...new Set([0, Math.round(this.maxCount() / 2), this.maxCount()])]);
  protected readonly middle = computed(() => Math.floor(this.days().length / 2));
  protected readonly hours = studyHours;
  protected readonly summary = computed(() => {
    const total = this.days().reduce((sum, day) => sum + day.reviewCount, 0);
    const activeDays = this.days().filter((day) => day.reviewCount > 0).length;
    return `Reviews per day, last ${this.days().length} days: ${total} reviews on ${activeDays} days`;
  });

  protected describe(day: DailyReviewCount): string {
    return `${day.reviewCount} review${day.reviewCount === 1 ? '' : 's'}, ${studyHours(day.studySeconds)} studied`;
  }

  protected heightOf(count: number): number {
    return (count / this.maxCount()) * 100;
  }
}
