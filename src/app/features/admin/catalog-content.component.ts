import { Component, computed, effect, inject, signal, untracked, viewChild } from '@angular/core';
import { ContentSubtopic } from '../../core/models/admin.models';
import { AdminCatalogTrack } from '../../core/models/catalog.models';
import { AdminService } from '../../core/services/admin.service';
import { apiErrorMessage } from '../../core/services/api-error';
import { CatalogService } from '../../core/services/catalog.service';
import { QuestionWriterService } from '../../core/services/question-writer.service';
import { WriteProgressComponent } from '../../shared/components/write-progress/write-progress.component';
import { ToastService } from '../../core/services/toast.service';
import { ConfirmDialogComponent } from '../../shared/components/confirm-dialog/confirm-dialog.component';
import { PendingSubtopicsComponent } from './pending-subtopics.component';
import { ErrorBannerComponent } from '../../shared/ui/error-banner.component';

@Component({
  selector: 'app-catalog-content',
  imports: [ConfirmDialogComponent, ErrorBannerComponent, PendingSubtopicsComponent, WriteProgressComponent],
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
    .pickers {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      margin-bottom: 12px;
    }
    .pickers .field {
      flex: 1 1 220px;
    }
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

  protected readonly writer = inject(QuestionWriterService);
  private readonly waiting = viewChild(PendingSubtopicsComponent);
  protected readonly topicName = computed(() => this.selectedRole()?.topics.find((topic) => topic.id === this.topicId())?.name ?? '');

  protected readonly tracks = signal<AdminCatalogTrack[]>([]);
  /** Roles without topics have nothing to pick. */
  protected readonly roles = computed(() => this.tracks().filter((track) => track.topics.length));
  protected readonly roleId = signal<number | null>(null);
  protected readonly selectedRole = computed(() => this.tracks().find((track) => track.id === this.roleId()));
  protected readonly topicId = signal<number | null>(null);
  protected readonly content = signal<ContentSubtopic[] | null>(null);
  protected readonly doomed = signal<ContentSubtopic | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly questionCount = computed(() => this.content()?.reduce((sum, each) => sum + each.questions.length, 0) ?? 0);

  constructor() {
    this.loadRoles();
    // Counts change as the AI adds questions.
    effect(() => {
      if (this.writer.written()) {
        untracked(() => {
          this.loadRoles();
          this.refresh();
        });
      }
    });
  }

  /** Nothing is picked for the admin: an empty choice shows nothing below it. */
  protected selectRole(value: string): void {
    this.roleId.set(value ? Number(value) : null);
    this.selectTopic('');
  }

  protected selectTopic(value: string): void {
    this.topicId.set(value ? Number(value) : null);
    this.content.set(null);
    this.error.set(null);
    this.refresh();
  }

  /** Questions belong to the lowest level, so a subtopic with children has no button. */
  protected isLeaf(subtopic: ContentSubtopic): boolean {
    return !this.content()?.some((other) => other.path.startsWith(`${subtopic.path} › `));
  }

  protected addToSubtopic(subtopic: ContentSubtopic): void {
    this.writer.start(subtopic.path, [subtopic]);
  }

  protected addToSelectedTopic(): void {
    const id = this.topicId();
    if (id !== null) {
      this.addToTopic(id, this.topicName());
    }
  }

  protected addToTopic(id: number, name: string): void {
    this.writer.writeTopics(name, [{ id, name }]);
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

  private loadRoles(): void {
    this.catalogService.listCatalogVisibility().subscribe({
      next: (tracks) => this.tracks.set(tracks),
      error: (error: unknown) => this.error.set(apiErrorMessage(error, 'Could not load the catalog.')),
    });
  }

  protected refresh(): void {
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
