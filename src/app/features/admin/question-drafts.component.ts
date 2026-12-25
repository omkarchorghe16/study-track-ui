import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { SubtopicCoverage } from '../../core/models/catalog-draft.models';
import { AdminCatalogTrack } from '../../core/models/catalog.models';
import { apiErrorMessage } from '../../core/services/api-error';
import { CatalogDraftsService } from '../../core/services/catalog-drafts.service';
import { CatalogService } from '../../core/services/catalog.service';
import { QuestionWriterService } from '../../core/services/question-writer.service';
import { WriteProgressComponent } from '../../shared/components/write-progress/write-progress.component';
import { PendingSubtopicsComponent } from './pending-subtopics.component';
import { ErrorBannerComponent } from '../../shared/ui/error-banner.component';
import { QuestionImportComponent } from './question-import.component';

/** Add catalog questions, written by AI (they wait for approval) or imported from a file (published at once). */
@Component({
  selector: 'app-question-drafts',
  imports: [ErrorBannerComponent, PendingSubtopicsComponent, QuestionImportComponent, WriteProgressComponent],
  standalone: true,
  templateUrl: './question-drafts.component.html',
  styles: `
    .panel {
      padding: 18px 20px;
    }
    .pickers {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      margin-bottom: 12px;
    }
    .field {
      flex: 1 1 220px;
    }
    select {
      width: 100%;
    }
  `,
})
export class QuestionDraftsComponent {
  private readonly draftsService = inject(CatalogDraftsService);
  private readonly catalogService = inject(CatalogService);
  protected readonly writer = inject(QuestionWriterService);

  protected readonly tracks = signal<AdminCatalogTrack[] | null>(null);
  protected readonly roles = computed(() => (this.tracks() ?? []).filter((track) => track.topics.length));
  protected readonly roleId = signal<number | null>(null);
  protected readonly selectedRole = computed(() => this.roles().find((track) => track.id === this.roleId()));
  protected readonly topicId = signal<number | null>(null);
  protected readonly coverage = signal<SubtopicCoverage[]>([]);
  protected readonly empty = computed(() => this.coverage().filter((each) => each.published === 0));
  protected readonly paths = computed(() => this.coverage().map((each) => each.path));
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

  protected selectRole(value: string): void {
    this.roleId.set(value ? Number(value) : null);
    this.selectTopic('');
  }

  protected selectTopic(value: string): void {
    this.topicId.set(value ? Number(value) : null);
    this.coverage.set([]);
    this.error.set(null);
    this.refresh();
  }

  /** The picked topic, or every topic of the role when none is picked. */
  protected generate(): void {
    const role = this.selectedRole();
    if (!role) {
      return;
    }
    const topic = role.topics.find((each) => each.id === this.topicId());
    this.writer.writeTopics(topic?.name ?? role.name, topic ? [topic] : role.topics);
  }

  protected refresh(): void {
    const topicId = this.topicId();
    if (topicId === null) {
      return;
    }
    this.draftsService.listCoverage(topicId).subscribe({
      next: (coverage) => this.topicId() === topicId && this.coverage.set(coverage),
      error: (error: unknown) => this.error.set(apiErrorMessage(error, 'Could not load the subtopics.')),
    });
  }
}
