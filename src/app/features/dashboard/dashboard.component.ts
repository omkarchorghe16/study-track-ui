import { Component, computed, inject, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { ResumePoint } from '../../core/models/progress.models';
import { StatsOverview } from '../../core/models/stats.models';
import { apiErrorMessage } from '../../core/services/api-error';
import { ProgressService } from '../../core/services/progress.service';
import { StatsService } from '../../core/services/stats.service';
import { PagerComponent, pageOf } from '../../shared/ui/pager.component';
import { ProgressBarComponent } from '../../shared/components/progress-bar/progress-bar.component';
import { ShellComponent } from '../../shared/components/shell/shell.component';
import { environment } from '../../../environments/environment';
import { ActivityChartComponent } from './activity-chart.component';
import { ActivityCalendarComponent } from './activity-calendar.component';
import { StudyGoalComponent } from './study-goal.component';
import { ProgressRingComponent } from './progress-ring.component';
import { ErrorBannerComponent } from '../../shared/ui/error-banner.component';
import { EmptyStateComponent } from '../../shared/ui/empty-state.component';
import { RolePickerComponent } from '../start/role-picker.component';
import { TodayListComponent } from './today-list.component';
import { WIDGET_NAMES, WidgetId, moveTo, readOrder, saveOrder } from './widget-order';

/**
 * Overall progress, "continue where you left off", flashcards due today with the streak, progress per topic and the
 * review history. Lists show five entries at a time. Numbers come from GET /stats/overview. The user can reorder the
 * widgets; this browser remembers the order.
 */
@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [
    EmptyStateComponent,
    ErrorBannerComponent,
    ShellComponent,
    RouterLink,
    ProgressBarComponent,
    ProgressRingComponent,
    ActivityChartComponent,
    StudyGoalComponent,
    ActivityCalendarComponent,
    TodayListComponent,
    RolePickerComponent,
    PagerComponent,
  ],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.scss',
})
export class DashboardComponent {
  private readonly statsService = inject(StatsService);
  private readonly progressService = inject(ProgressService);

  protected readonly stats = signal<StatsOverview | null>(null);
  /** The last place in each topic, newest first. */
  protected readonly recent = signal<ResumePoint[]>([]);
  protected readonly recentPage = signal(0);
  protected readonly studyPage = signal(0);
  protected readonly topicPage = signal(0);
  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);
  protected readonly swaggerUrl = `${environment.apiDocsBaseUrl}/swagger-ui.html`;

  protected readonly activeTopics = computed(() => (this.stats()?.topics ?? []).filter((topic) => !topic.archived));
  protected readonly topicsToStudy = computed(() => this.activeTopics().filter((topic) => topic.dueCount + topic.newCount > 0));

  protected readonly shownRecent = computed(() => pageOf(this.recent(), this.recentPage()));
  protected readonly shownStudy = computed(() => pageOf(this.topicsToStudy(), this.studyPage()));
  protected readonly shownTopics = computed(() => pageOf(this.activeTopics(), this.topicPage()));

  protected readonly today = viewChild(TodayListComponent);
  protected readonly order = signal(readOrder());
  protected readonly arranging = signal(false);
  protected readonly names = WIDGET_NAMES;
  private dragged: WidgetId | null = null;

  constructor() {
    this.load();
  }

  protected move(id: WidgetId, to: number): void {
    this.order.set(moveTo(this.order(), id, to));
    saveOrder(this.order());
  }

  protected startDrag(id: WidgetId, event: DragEvent): void {
    this.dragged = id;
    // Firefox only drags an element that carries data.
    event.dataTransfer?.setData('text/plain', id);
  }

  protected dragOver(event: DragEvent): void {
    if (this.dragged) {
      event.preventDefault();
    }
  }

  protected drop(at: number, event: DragEvent): void {
    event.preventDefault();
    if (this.dragged) {
      this.move(this.dragged, at);
      this.dragged = null;
    }
  }

  protected load(): void {
    this.loading.set(true);
    this.loadError.set(null);
    forkJoin([this.statsService.getOverview(), this.progressService.listRecentPlaces()]).subscribe({
      next: ([stats, recent]) => {
        this.stats.set(stats);
        this.recent.set(recent);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.loadError.set(apiErrorMessage(error, 'Could not load your progress.'));
      },
    });
  }
}
