import { Component, computed, effect, inject, output, signal, untracked } from '@angular/core';
import { Observable } from 'rxjs';
import { PendingSubtopic } from '../../core/models/admin.models';
import { AdminService } from '../../core/services/admin.service';
import { apiErrorMessage } from '../../core/services/api-error';
import { QuestionWriterService } from '../../core/services/question-writer.service';
import { ToastService } from '../../core/services/toast.service';
import { ConfirmDialogComponent } from '../../shared/components/confirm-dialog/confirm-dialog.component';
import { ApprovalToolbarComponent } from './approval-toolbar.component';
import { createSelection } from './selection';

/** Everything waiting for the admin's approval, shown first whatever role and topic are picked. */
@Component({
  selector: 'app-pending-subtopics',
  imports: [ApprovalToolbarComponent, ConfirmDialogComponent],
  template: `
    @if (pending().length) {
      <section class="card waiting" aria-labelledby="waiting-heading">
        <h2 id="waiting-heading">Waiting for approval ({{ pending().length }})</h2>
        <p class="text-muted">New subtopics stay hidden from learners until approved.</p>
        <app-approval-toolbar
          [total]="pending().length"
          [selected]="selection.ids().size"
          [busy]="busy()"
          (selectAll)="selectAll($event)"
          (approveSelected)="approveSelected()"
          (approveAll)="approve(pending())"
        />
        @for (group of groups(); track group.title) {
          <div class="row group">
            <h3>{{ group.title }}</h3>
            <button
              type="button"
              class="btn btn-small btn-primary"
              [attr.aria-label]="'Approve group (' + group.subtopics.length + '): ' + group.title"
              [disabled]="busy()"
              (click)="approve(group.subtopics)"
            >
              Approve group ({{ group.subtopics.length }})
            </button>
          </div>
          <ul>
            @for (each of group.subtopics; track each.catalogSubtopicId) {
              <li class="row">
                <label
                  ><input
                    type="checkbox"
                    [attr.aria-label]="'Select ' + each.name + ' in ' + each.topic"
                    [checked]="selection.ids().has(each.catalogSubtopicId)"
                    (change)="selection.toggle(each.catalogSubtopicId)"
                  />
                  <strong>{{ each.name }}</strong>
                  <span class="text-muted">{{ each.questions }} questions</span></label
                >
                <span class="row">
                  <button
                    type="button"
                    class="btn btn-small btn-primary"
                    [attr.aria-label]="'Approve ' + each.name + ' in ' + each.topic"
                    [disabled]="busy()"
                    (click)="approve([each])"
                  >
                    Approve
                  </button>
                  <button
                    type="button"
                    class="btn btn-small btn-danger"
                    [attr.aria-label]="'Delete ' + each.name + ' in ' + each.topic"
                    [disabled]="busy()"
                    (click)="doomed.set(each)"
                  >
                    Delete
                  </button>
                </span>
              </li>
            }
          </ul>
        }
      </section>
    }
    @if (doomed(); as each) {
      <app-confirm-dialog
        [open]="true"
        heading="Delete this subtopic?"
        [message]="each.name"
        (confirmed)="deleteDoomed(each)"
        (cancelled)="doomed.set(null)"
      />
    }
  `,
  styles: `
    .waiting {
      padding: 14px 18px;
      margin-bottom: 16px;
      border-color: var(--accent);
    }
    h2 {
      margin: 0;
    }
    .row {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: center;
      gap: 8px;
    }
    ul {
      list-style: none;
      margin: 0;
      padding: 0;
    }
    h3 {
      margin: 0;
    }
    .group {
      margin-top: 12px;
    }
    li {
      padding: 6px 0;
      border-top: 1px solid var(--border);
    }
  `,
})
export class PendingSubtopicsComponent {
  private readonly adminService = inject(AdminService);
  private readonly writer = inject(QuestionWriterService);
  private readonly toastService = inject(ToastService);

  /** Something was approved or deleted, so lists below may be out of date. */
  readonly changed = output<void>();

  protected readonly pending = signal<PendingSubtopic[]>([]);
  protected readonly doomed = signal<PendingSubtopic | null>(null);
  protected readonly busy = signal(false);
  protected readonly selection = createSelection();
  protected readonly groups = computed(() => {
    const byTopic = new Map<string, PendingSubtopic[]>();
    for (const each of this.pending()) {
      const title = `${each.role} › ${each.topic}`;
      byTopic.set(title, [...(byTopic.get(title) ?? []), each]);
    }
    return [...byTopic].map(([title, subtopics]) => ({ title, subtopics }));
  });

  constructor() {
    this.reload();
    effect(() => {
      if (this.writer.written()) {
        untracked(() => this.reload());
      }
    });
  }

  /** Also called by the page when it approves or deletes on its own. */
  reload(): void {
    this.adminService.listPendingSubtopics().subscribe({
      next: (pending) => this.pending.set(pending),
      error: (error: unknown) => this.toastService.showError(apiErrorMessage(error, 'Could not load what waits for approval.')),
    });
  }

  protected selectAll(all: boolean): void {
    this.selection.set(all ? this.pending().map((each) => each.catalogSubtopicId) : []);
  }

  protected approveSelected(): void {
    this.approve(this.pending().filter((each) => this.selection.ids().has(each.catalogSubtopicId)));
  }

  protected approve(subtopics: PendingSubtopic[]): void {
    const done = subtopics.length === 1 ? `“${subtopics[0].name}” approved.` : `${subtopics.length} subtopics approved.`;
    this.run(this.adminService.approveSubtopics(subtopics.map((each) => each.catalogSubtopicId)), done);
  }

  protected deleteDoomed(doomed: PendingSubtopic): void {
    this.doomed.set(null);
    this.run(this.adminService.deleteSubtopic(doomed.catalogSubtopicId), `“${doomed.name}” deleted.`);
  }

  private run(change: Observable<unknown>, done: string): void {
    this.busy.set(true);
    change.subscribe({
      next: () => {
        this.busy.set(false);
        this.selection.set([]);
        this.toastService.showSuccess(done);
        this.reload();
        this.changed.emit();
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.toastService.showError(apiErrorMessage(error, 'Could not change it.'));
      },
    });
  }
}
