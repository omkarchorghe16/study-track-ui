import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, DestroyRef, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { Subscription, forkJoin, switchMap, takeWhile, timer } from 'rxjs';
import { IMPORT_STATUS_LABELS, ImportCandidate, ImportJob, isCandidateOpen, isImportRunning } from '../../core/models/import.models';
import { ITEM_TYPES, ItemStatus } from '../../core/models/item.models';
import { Topic } from '../../core/models/topic.models';
import { SubtopicOption, flattenSubtopics } from '../../core/models/subtopic.models';
import { apiErrorMessage } from '../../core/services/api-error';
import { ImportsService } from '../../core/services/imports.service';
import { ProgressService } from '../../core/services/progress.service';
import { TopicsService } from '../../core/services/topics.service';
import { ToastService } from '../../core/services/toast.service';
import { SubtopicsService } from '../../core/services/subtopics.service';
import { UsersService } from '../../core/services/users.service';
import { ProgressBarComponent } from '../../shared/components/progress-bar/progress-bar.component';
import { RichContentComponent } from '../../shared/components/rich-content/rich-content.component';
import { ShellComponent } from '../../shared/components/shell/shell.component';
import { ErrorBannerComponent } from '../../shared/ui/error-banner.component';
import { DocumentPreviewComponent } from './document-preview.component';

const POLL_INTERVAL_MS = 2500;

/**
 * Import page (`/import`, `/import?job=`): an admin reads questions from a Word or PDF file and saves them to await
 * approval. Earlier file imports into a topic are listed, each with its saved questions and a "completed" checkbox
 * stored as the question's DONE status.
 */
@Component({
  selector: 'app-import',
  standalone: true,
  imports: [
    ErrorBannerComponent,
    ShellComponent,
    RouterLink,
    DatePipe,
    DecimalPipe,
    ProgressBarComponent,
    RichContentComponent,
    DocumentPreviewComponent,
  ],
  templateUrl: './import.component.html',
  styleUrl: './import.component.scss',
})
export class ImportComponent {
  private readonly importsService = inject(ImportsService);
  private readonly progressService = inject(ProgressService);
  private readonly topicsService = inject(TopicsService);
  private readonly subtopicsService = inject(SubtopicsService);
  private readonly toastService = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  /** Query parameter ?job= to open an import. */
  readonly job = input<number | undefined, unknown>(undefined, { transform: optionalNumber });

  protected readonly statusLabels = IMPORT_STATUS_LABELS;
  protected readonly isCandidateOpen = isCandidateOpen;

  protected readonly topics = signal<Topic[]>([]);
  protected readonly recentImports = signal<ImportJob[]>([]);
  protected readonly loadError = signal<string | null>(null);
  protected readonly isAdmin = signal(false);

  protected readonly currentJob = signal<ImportJob | null>(null);
  protected readonly jobError = signal<string | null>(null);
  protected readonly candidates = signal<ImportCandidate[]>([]);
  protected readonly candidatesLoading = signal(false);
  protected readonly subtopicOptions = signal<SubtopicOption[]>([]);
  protected readonly expandedIds = signal<ReadonlySet<number>>(new Set());
  protected readonly actionBusy = signal(false);
  /** Saved questions whose completed checkbox is being stored. */
  protected readonly savingCompletion = signal<ReadonlySet<number>>(new Set());

  protected readonly running = computed(() => {
    const job = this.currentJob();
    return job !== null && isImportRunning(job.status);
  });
  protected readonly reviewable = computed(() => {
    const status = this.currentJob()?.status;
    return status === 'READY_FOR_REVIEW' || status === 'COMPLETED';
  });
  protected readonly openCandidates = computed(() => this.candidates().filter((candidate) => isCandidateOpen(candidate.status)));
  protected readonly completedCount = computed(() => this.candidates().filter((candidate) => candidate.questionStatus === 'DONE').length);
  protected readonly topicName = computed(() => {
    const job = this.currentJob();
    return job ? (this.topics().find((topic) => topic.id === job.topicId)?.name ?? '—') : '—';
  });

  private polling: Subscription | null = null;

  constructor() {
    this.loadStartData();
    inject(UsersService)
      .getCurrentUser()
      .subscribe({
        next: (user) => this.isAdmin.set(user.admin),
        error: (error: unknown) => this.loadError.set(apiErrorMessage(error, 'Could not load your account.')),
      });
    effect(() => {
      const jobId = this.job();
      untracked(() => (jobId === undefined ? this.closeJob() : this.openJob(jobId)));
    });
  }

  protected loadStartData(): void {
    this.loadError.set(null);
    forkJoin({ topics: this.topicsService.listTopics(), imports: this.importsService.listImports(10) }).subscribe({
      next: ({ topics, imports }) => {
        this.topics.set(topics);
        this.recentImports.set(imports);
      },
      error: (error: unknown) => this.loadError.set(apiErrorMessage(error, 'Could not load your topics and imports.')),
    });
  }

  protected topicNameFor(topicId: number): string {
    return this.topics().find((topic) => topic.id === topicId)?.name ?? '—';
  }

  protected typeLabel(candidate: ImportCandidate): string {
    return ITEM_TYPES.find((type) => type.value === candidate.itemType)?.label ?? candidate.itemType;
  }

  protected subtopicLabel(candidate: ImportCandidate): string {
    if (candidate.targetSubtopicId !== undefined) {
      return this.subtopicOptions().find((option) => option.id === candidate.targetSubtopicId)?.path ?? '—';
    }
    return candidate.suggestedSubtopicPath?.replace(/\s*>\s*/g, ' › ') || 'Imported';
  }

  protected toggleExpanded(candidateId: number): void {
    this.expandedIds.update((ids) => toggled(ids, candidateId));
  }

  /** Ticked: the user went through the question, saved as DONE; unticked: back to NOT_STARTED. */
  protected setCompleted(candidate: ImportCandidate, completed: boolean): void {
    const questionId = candidate.createdItemId;
    if (questionId === undefined || this.savingCompletion().has(candidate.id)) {
      return;
    }
    const status: ItemStatus = completed ? 'DONE' : 'NOT_STARTED';
    this.savingCompletion.update((ids) => toggled(ids, candidate.id));
    this.progressService.updateItemProgress(questionId, { status }).subscribe({
      next: (progress) => {
        this.savingCompletion.update((ids) => toggled(ids, candidate.id));
        this.candidates.update((list) =>
          list.map((each) => (each.id === candidate.id ? { ...each, questionStatus: progress.status } : each)),
        );
      },
      error: (error: unknown) => {
        this.savingCompletion.update((ids) => toggled(ids, candidate.id));
        this.toastService.showError(apiErrorMessage(error, 'Could not save the completed mark.'));
      },
    });
  }

  /** Older imports may have questions that were never saved; this saves them all. */
  protected saveRemaining(): void {
    const job = this.currentJob();
    if (!job || this.actionBusy()) {
      return;
    }
    this.actionBusy.set(true);
    this.importsService.approveCandidates(job.id, { all: true }).subscribe({
      next: (response) => {
        this.actionBusy.set(false);
        this.currentJob.set(response.job);
        this.toastService.showSuccess(`Saved ${plural(response.approvedCount, 'question')}.`);
        this.loadReview(response.job);
      },
      error: (error: unknown) => {
        this.actionBusy.set(false);
        this.toastService.showError(apiErrorMessage(error, 'Could not save the questions.'));
      },
    });
  }

  private openJob(jobId: number): void {
    this.stopPolling();
    this.currentJob.set(null);
    this.jobError.set(null);
    this.candidates.set([]);
    this.expandedIds.set(new Set());
    this.polling = timer(0, POLL_INTERVAL_MS)
      .pipe(
        switchMap(() => this.importsService.getImport(jobId)),
        takeWhile((job) => isImportRunning(job.status), true),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (job) => {
          this.currentJob.set(job);
          if (!isImportRunning(job.status)) {
            this.loadReview(job);
          }
        },
        error: (error: unknown) => this.jobError.set(apiErrorMessage(error, 'Could not load the import.')),
      });
  }

  private closeJob(): void {
    this.stopPolling();
    this.currentJob.set(null);
    this.jobError.set(null);
    this.loadStartData();
  }

  private stopPolling(): void {
    this.polling?.unsubscribe();
    this.polling = null;
  }

  private loadReview(job: ImportJob): void {
    if (job.status === 'FAILED' && job.candidates.total === 0) {
      return;
    }
    this.candidatesLoading.set(true);
    forkJoin({
      candidates: this.importsService.listCandidates(job.id),
      tree: this.subtopicsService.listSubtopicTree(job.topicId),
    }).subscribe({
      next: ({ candidates, tree }) => {
        this.candidatesLoading.set(false);
        this.candidates.set(candidates);
        this.subtopicOptions.set(flattenSubtopics(tree));
      },
      error: (error: unknown) => {
        this.candidatesLoading.set(false);
        this.jobError.set(apiErrorMessage(error, 'Could not load the questions.'));
      },
    });
  }
}

function toggled(ids: ReadonlySet<number>, id: number): ReadonlySet<number> {
  const next = new Set(ids);
  if (!next.delete(id)) {
    next.add(id);
  }
  return next;
}

function plural(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? '' : 's'}`;
}

function optionalNumber(value: unknown): number | undefined {
  if (value === undefined || value === null || value === '') {
    return undefined;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}
