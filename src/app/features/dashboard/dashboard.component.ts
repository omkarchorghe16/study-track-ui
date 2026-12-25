import { Component, computed, inject, signal } from '@angular/core';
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
import { StudyPlanComponent } from './study-plan.component';
import { ProgressRingComponent } from './progress-ring.component';
import { ErrorBannerComponent } from '../../shared/ui/error-banner.component';
import { EmptyStateComponent } from '../../shared/ui/empty-state.component';
import { RolePickerComponent } from '../start/role-picker.component';
import { TodayListComponent } from './today-list.component';

/**
 * Overall progress, "continue where you left off", flashcards due today with the streak, progress per topic and the
 * review history. Lists show five entries at a time. Numbers come from GET /stats/overview.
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
    StudyPlanComponent,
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

  constructor() {
    this.load();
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

  /** The item if one was opened, else the subtopic, else the topic. */
  protected continueLink(resume: ResumePoint): (string | number)[] {
    return resume.itemId ? ['/items', resume.itemId] : ['/topics', resume.topicId];
  }

  protected continueQuery(resume: ResumePoint): Record<string, number> | null {
    return !resume.itemId && resume.subtopicId ? { subtopic: resume.subtopicId } : null;
  }
}
