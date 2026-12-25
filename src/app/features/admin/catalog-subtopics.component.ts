import { Component, computed, effect, inject, signal, untracked, viewChild } from '@angular/core';
import { ContentSubtopic } from '../../core/models/admin.models';
import { AdminCatalogTrack } from '../../core/models/catalog.models';
import { AdminService } from '../../core/services/admin.service';
import { apiErrorMessage } from '../../core/services/api-error';
import { CatalogDraftsService } from '../../core/services/catalog-drafts.service';
import { CatalogService } from '../../core/services/catalog.service';
import { QuestionWriterService } from '../../core/services/question-writer.service';
import { ToastService } from '../../core/services/toast.service';
import { ConfirmDialogComponent } from '../../shared/components/confirm-dialog/confirm-dialog.component';
import { WriteProgressComponent } from '../../shared/components/write-progress/write-progress.component';
import { ErrorBannerComponent } from '../../shared/ui/error-banner.component';
import { CatalogTopicPickerComponent } from './catalog-topic-picker.component';
import { PendingSubtopicsComponent } from './pending-subtopics.component';

/** Subtopics: all that wait for approval first, then those of one topic. */
@Component({
  selector: 'app-catalog-subtopics',
  imports: [CatalogTopicPickerComponent, ConfirmDialogComponent, ErrorBannerComponent, PendingSubtopicsComponent, WriteProgressComponent],
  templateUrl: './catalog-subtopics.component.html',
  styles: `
    h2 {
      font-size: 1rem;
    }
    .card {
      padding: 10px 16px;
      margin-bottom: 8px;
    }
    .row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    .off {
      color: var(--muted);
    }
  `,
})
export class CatalogSubtopicsComponent {
  private readonly adminService = inject(AdminService);
  private readonly catalogService = inject(CatalogService);
  private readonly draftsService = inject(CatalogDraftsService);
  private readonly toastService = inject(ToastService);
  protected readonly writer = inject(QuestionWriterService);
  private readonly waiting = viewChild(PendingSubtopicsComponent);

  protected readonly tracks = signal<AdminCatalogTrack[]>([]);
  protected readonly topicId = signal<number | null>(null);
  protected readonly topicName = computed(
    () =>
      this.tracks()
        .flatMap((track) => track.topics)
        .find((topic) => topic.id === this.topicId())?.name ?? '',
  );
  protected readonly content = signal<ContentSubtopic[] | null>(null);
  protected readonly doomed = signal<ContentSubtopic | null>(null);
  protected readonly asking = signal(false);
  /** Stop was pressed while the AI was writing subtopics. */
  protected readonly stoppingSubtopics = signal(false);
  protected readonly error = signal<string | null>(null);

  constructor() {
    this.catalogService.listCatalogVisibility().subscribe({
      next: (tracks) => this.tracks.set(tracks),
      error: (error: unknown) => this.error.set(apiErrorMessage(error, 'Could not load the catalog.')),
    });
    effect(() => {
      if (this.writer.written()) {
        untracked(() => this.refresh());
      }
    });
  }

  protected selectTopic(topicId: number | null): void {
    this.topicId.set(topicId);
    this.content.set(null);
    this.error.set(null);
    this.refresh();
  }

  /** Questions belong to the lowest level, so a subtopic with children has no button. */
  protected isLeaf(subtopic: ContentSubtopic): boolean {
    return !this.content()?.some((other) => other.path.startsWith(`${subtopic.path} › `));
  }

  protected generateSubtopics(): void {
    const topicId = this.topicId();
    if (topicId === null) {
      return;
    }
    this.stoppingSubtopics.set(false);
    this.asking.set(true);
    this.draftsService.addMissingSubtopics(topicId).subscribe({
      next: (names) => {
        this.asking.set(false);
        const found = names.length === 1 ? 'new subtopic waits' : 'new subtopics wait';
        this.toastService.showSuccess(`${names.length} ${found} for approval.`);
        this.refresh();
        this.waiting()?.reload();
      },
      error: (error: unknown) => {
        this.asking.set(false);
        this.toastService.showError(apiErrorMessage(error, 'Could not write subtopics.'));
      },
    });
  }

  protected generateQuestions(subtopic: ContentSubtopic): void {
    this.writer.start(subtopic.path, [subtopic]);
  }

  protected showSubtopic(subtopic: ContentSubtopic, visible: boolean): void {
    this.apply(this.adminService.setSubtopicVisible(subtopic.catalogSubtopicId, visible));
  }

  protected deleteDoomed(): void {
    const doomed = this.doomed();
    if (doomed) {
      this.doomed.set(null);
      this.apply(this.adminService.deleteSubtopic(doomed.catalogSubtopicId));
    }
  }

  protected refresh(): void {
    const topicId = this.topicId();
    if (topicId === null) {
      return;
    }
    this.adminService.listContent(topicId).subscribe({
      next: (content) => {
        if (this.topicId() === topicId) {
          // Waiting ones first.
          this.content.set([...content].sort((a, b) => Number(!!b.pending) - Number(!!a.pending)));
        }
      },
      error: (error: unknown) => this.error.set(apiErrorMessage(error, 'Could not load the topic.')),
    });
  }

  private apply(change: ReturnType<AdminService['deleteSubtopic']>): void {
    change.subscribe({
      next: () => {
        this.refresh();
        this.waiting()?.reload();
      },
      error: (error: unknown) => {
        this.toastService.showError(apiErrorMessage(error, 'Could not save the change.'));
        this.refresh();
      },
    });
  }
}
