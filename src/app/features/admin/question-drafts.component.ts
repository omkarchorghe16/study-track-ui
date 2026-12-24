import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { concatMap, from, tap } from 'rxjs';
import { SubtopicCoverage } from '../../core/models/catalog-draft.models';
import { AdminCatalogTrack } from '../../core/models/catalog.models';
import { apiErrorMessage } from '../../core/services/api-error';
import { CatalogDraftsService } from '../../core/services/catalog-drafts.service';
import { CatalogService } from '../../core/services/catalog.service';
import { ErrorBannerComponent } from '../../shared/ui/error-banner.component';
import { CatalogTopicPickerComponent } from './catalog-topic-picker.component';
import { QuestionImportComponent } from './question-import.component';

/** Add catalog questions, written by AI or pasted from a chat. They are published at once. */
@Component({
  selector: 'app-question-drafts',
  imports: [CatalogTopicPickerComponent, ErrorBannerComponent, QuestionImportComponent],
  standalone: true,
  templateUrl: './question-drafts.component.html',
})
export class QuestionDraftsComponent {
  private readonly draftsService = inject(CatalogDraftsService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly tracks = signal<AdminCatalogTrack[] | null>(null);
  protected readonly topicId = signal<number | null>(null);
  protected readonly coverage = signal<SubtopicCoverage[]>([]);
  /** Subtopics filled by one press of the button, to stay inside a free key's limits. */
  protected readonly batch = 5;
  /** "2 of 5" while generating. */
  protected readonly progress = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);

  protected readonly empty = computed(() => this.coverage().filter((each) => each.published === 0));

  constructor() {
    inject(CatalogService)
      .listCatalogVisibility()
      .subscribe({
        next: (tracks) => {
          this.tracks.set(tracks);
          const topics = tracks.flatMap((track) => track.topics);
          const first = topics.find((each) => each.name === 'Core Java') ?? topics[0];
          if (first) {
            this.selectTopic(first.id);
          }
        },
        error: (error: unknown) => this.error.set(apiErrorMessage(error, 'Could not load the catalog.')),
      });
  }

  protected selectTopic(topicId: number): void {
    this.topicId.set(topicId);
    this.coverage.set([]);
    this.refresh();
  }

  /** Subtopics without any question, one call after another so the provider's rate limit is respected. */
  protected generate(): void {
    const targets = this.empty().slice(0, this.batch);
    if (!targets.length || this.progress()) {
      return;
    }
    this.error.set(null);
    this.progress.set(`0 of ${targets.length}`);
    let done = 0;
    from(targets)
      .pipe(
        concatMap((target) => this.draftsService.generateDrafts(target.catalogSubtopicId)),
        tap(() => {
          this.progress.set(`${++done} of ${targets.length}`);
          this.refresh();
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        complete: () => this.progress.set(null),
        error: (error: unknown) => {
          this.progress.set(null);
          this.error.set(apiErrorMessage(error, 'The AI could not write the questions.'));
          this.refresh();
        },
      });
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
