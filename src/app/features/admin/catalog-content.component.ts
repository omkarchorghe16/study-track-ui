import { Component, computed, inject, signal } from '@angular/core';
import { ContentQuestion, ContentSubtopic } from '../../core/models/admin.models';
import { DraftUpdate } from '../../core/models/catalog-draft.models';
import { difficultyLabel, DIFFICULTIES } from '../../core/models/item.models';
import { AdminService } from '../../core/services/admin.service';
import { apiErrorMessage } from '../../core/services/api-error';
import { CatalogService } from '../../core/services/catalog.service';
import { ToastService } from '../../core/services/toast.service';
import { ConfirmDialogComponent } from '../../shared/components/confirm-dialog/confirm-dialog.component';
import { ErrorBannerComponent } from '../../shared/ui/error-banner.component';

interface Doomed {
  kind: 'subtopic' | 'question';
  id: number;
  name: string;
}

/** Show, hide, correct and delete a catalog topic's subtopics and questions; send new ones to added topics. */
@Component({
  selector: 'app-catalog-content',
  imports: [ConfirmDialogComponent, ErrorBannerComponent],
  templateUrl: './catalog-content.component.html',
  styles: `
    .row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 10px;
    }
    .subtopic,
    .question {
      padding: 12px 14px;
      margin-bottom: 10px;
    }
    .question {
      border-top: 1px solid var(--border);
    }
    textarea,
    select {
      width: 100%;
    }
    .off {
      color: var(--muted);
    }
  `,
})
export class CatalogContentComponent {
  private readonly adminService = inject(AdminService);
  private readonly toastService = inject(ToastService);
  private readonly catalogService = inject(CatalogService);

  protected readonly difficulties = DIFFICULTIES;
  protected readonly difficultyLabel = difficultyLabel;
  protected readonly topics = signal<{ id: number; name: string }[]>([]);
  protected readonly topicId = signal<number | null>(null);
  protected readonly content = signal<ContentSubtopic[] | null>(null);
  protected readonly editing = signal<number | null>(null);
  protected readonly doomed = signal<Doomed | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly questionCount = computed(() => this.content()?.reduce((sum, each) => sum + each.questions.length, 0) ?? 0);

  constructor() {
    this.catalogService.listCatalogVisibility().subscribe({
      next: (tracks) => {
        const topics = tracks.flatMap((track) => track.topics.map((topic) => ({ id: topic.id, name: `${track.name} › ${topic.name}` })));
        this.topics.set(topics);
        if (topics[0]) {
          this.select(topics[0].id);
        } else {
          this.content.set([]);
        }
      },
      error: (error: unknown) => this.error.set(apiErrorMessage(error, 'Could not load the catalog.')),
    });
  }

  protected select(topicId: number): void {
    this.topicId.set(topicId);
    this.content.set(null);
    this.editing.set(null);
    this.refresh();
  }

  protected showSubtopic(subtopic: ContentSubtopic, visible: boolean): void {
    this.apply(this.adminService.setSubtopicVisible(subtopic.catalogSubtopicId, visible));
  }

  protected showQuestion(question: ContentQuestion, visible: boolean): void {
    this.apply(this.adminService.setQuestionVisible(question.id, visible));
  }

  protected save(question: ContentQuestion, form: HTMLFormElement): void {
    const values = Object.fromEntries(new FormData(form)) as unknown as DraftUpdate;
    this.apply(this.adminService.updateQuestion(question.id, values));
  }

  protected deleteDoomed(): void {
    const doomed = this.doomed();
    if (!doomed) {
      return;
    }
    this.doomed.set(null);
    this.apply(doomed.kind === 'subtopic' ? this.adminService.deleteSubtopic(doomed.id) : this.adminService.deleteQuestion(doomed.id));
  }

  protected sendToMyTopics(): void {
    this.catalogService.syncAll().subscribe({
      next: ({ added, skipped }) =>
        this.toastService.showSuccess(
          `Added ${added} new questions to your topics${skipped ? `; ${skipped} have no matching subtopic` : ''}.`,
        ),
      error: (error: unknown) => this.toastService.showError(apiErrorMessage(error, 'Could not send the questions.')),
    });
  }

  private apply(change: ReturnType<AdminService['deleteQuestion']>): void {
    change.subscribe({
      next: () => {
        this.editing.set(null);
        this.refresh();
      },
      error: (error: unknown) => {
        this.toastService.showError(apiErrorMessage(error, 'Could not save the change.'));
        this.refresh();
      },
    });
  }

  private refresh(): void {
    const topicId = this.topicId();
    if (topicId === null) {
      return;
    }
    this.adminService.listContent(topicId).subscribe({
      next: (content) => this.topicId() === topicId && this.content.set(content),
      error: (error: unknown) => this.error.set(apiErrorMessage(error, 'Could not load the topic.')),
    });
  }
}
