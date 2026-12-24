import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { Observable, catchError, concatMap, from, map, of, toArray } from 'rxjs';
import { SubtopicCoverage } from '../../core/models/catalog-draft.models';
import { AdminCatalogTopic, AdminCatalogTrack } from '../../core/models/catalog.models';
import { apiErrorMessage } from '../../core/services/api-error';
import { CatalogDraftsService } from '../../core/services/catalog-drafts.service';
import { CatalogService } from '../../core/services/catalog.service';
import { QuestionWriterService, WriteTarget } from '../../core/services/question-writer.service';
import { ErrorBannerComponent } from '../../shared/ui/error-banner.component';
import { QuestionImportComponent } from './question-import.component';

/** Add catalog questions, written by AI or imported from a file. They are published at once. */
@Component({
  selector: 'app-question-drafts',
  imports: [ErrorBannerComponent, QuestionImportComponent],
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
    .failure {
      color: var(--negative-text);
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
    const targets = from(topic ? [topic] : role.topics).pipe(
      concatMap((each) => this.targetsOf(each)),
      toArray(),
      map((lists) => lists.flat()),
    );
    this.writer.start(topic?.name ?? role.name, targets);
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

  /** Missing subtopics are added first, so they get questions too. If that fails, the existing ones still do. */
  private targetsOf(topic: AdminCatalogTopic): Observable<WriteTarget[]> {
    if (this.writer.job()?.stopping) {
      return of([]);
    }
    return this.draftsService.addMissingSubtopics(topic.id).pipe(
      catchError((error: unknown) => {
        this.error.set(apiErrorMessage(error, `Could not look for missing subtopics of ${topic.name}.`));
        return of([]);
      }),
      concatMap(() => this.draftsService.listCoverage(topic.id)),
    );
  }
}
