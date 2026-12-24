import { Component, computed, inject, signal } from '@angular/core';
import { ContentSubtopic } from '../../core/models/admin.models';
import { AdminCatalogTrack } from '../../core/models/catalog.models';
import { AdminService } from '../../core/services/admin.service';
import { apiErrorMessage } from '../../core/services/api-error';
import { CatalogService } from '../../core/services/catalog.service';
import { ToastService } from '../../core/services/toast.service';
import { ConfirmDialogComponent } from '../../shared/components/confirm-dialog/confirm-dialog.component';
import { ErrorBannerComponent } from '../../shared/ui/error-banner.component';
import { CatalogTopicPickerComponent } from './catalog-topic-picker.component';

@Component({
  selector: 'app-catalog-content',
  imports: [CatalogTopicPickerComponent, ConfirmDialogComponent, ErrorBannerComponent],
  templateUrl: './catalog-content.component.html',
  styles: `
    .row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
    }
    .subtopic {
      padding: 10px 14px;
      margin-bottom: 8px;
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

  protected readonly tracks = signal<AdminCatalogTrack[]>([]);
  protected readonly topicId = signal<number | null>(null);
  protected readonly content = signal<ContentSubtopic[] | null>(null);
  protected readonly doomed = signal<ContentSubtopic | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly questionCount = computed(() => this.content()?.reduce((sum, each) => sum + each.questions.length, 0) ?? 0);

  constructor() {
    this.catalogService.listCatalogVisibility().subscribe({
      next: (tracks) => {
        this.tracks.set(tracks);
        const first = tracks.flatMap((track) => track.topics)[0];
        if (first) {
          this.select(first.id);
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
    this.refresh();
  }

  protected showSubtopic(subtopic: ContentSubtopic, visible: boolean): void {
    this.apply(this.adminService.setSubtopicVisible(subtopic.catalogSubtopicId, visible));
  }

  protected deleteDoomed(): void {
    const doomed = this.doomed();
    if (!doomed) {
      return;
    }
    this.doomed.set(null);
    this.apply(this.adminService.deleteSubtopic(doomed.catalogSubtopicId));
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

  private apply(change: ReturnType<AdminService['deleteSubtopic']>): void {
    change.subscribe({
      next: () => this.refresh(),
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
