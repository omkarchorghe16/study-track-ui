import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { Observable } from 'rxjs';
import { AdminCatalogTrack } from '../../core/models/catalog.models';
import { AdminService } from '../../core/services/admin.service';
import { apiErrorMessage } from '../../core/services/api-error';
import { CatalogService } from '../../core/services/catalog.service';
import { ToastService } from '../../core/services/toast.service';
import { WritingStatusService, isWriting, subtopicsOf } from '../../core/services/writing-status.service';
import { ErrorBannerComponent } from '../../shared/ui/error-banner.component';
import { AddRolesDialogComponent } from './add-roles-dialog.component';
import { ApprovalToolbarComponent } from './approval-toolbar.component';
import { createSelection } from './selection';
import { WritingProgressComponent } from './writing-progress.component';

/** Every role: those waiting for approval first, newest first. */
@Component({
  selector: 'app-catalog-roles',
  imports: [AddRolesDialogComponent, ApprovalToolbarComponent, ErrorBannerComponent, WritingProgressComponent],
  template: `
    <div class="row">
      <h2>Roles</h2>
      <button type="button" class="btn btn-small btn-primary" (click)="adding.set(true)">Add roles</button>
    </div>
    <app-add-roles-dialog [open]="adding()" (closed)="adding.set(false)" (added)="refresh()" />
    <p class="text-muted">Learners see a role once it is approved. Its topics, subtopics and questions are approved on their own tabs.</p>
    @if (error()) {
      <app-error-banner [message]="error()" [retryable]="true" (retry)="load()" />
    }
    @if (tracks(); as list) {
      <app-approval-toolbar
        [total]="waiting().length"
        [selected]="selection.ids().size"
        [busy]="busy()"
        (selectAll)="selectAll($event)"
        (approveSelected)="approve(selected())"
        (approveAll)="approve(waitingIds())"
      />
      @for (track of list; track track.id) {
        <section class="card">
          <div class="row">
            @if (track.visible) {
              <span
                ><strong>{{ track.name }}</strong> <span class="text-muted">{{ summary(track) }}</span></span
              >
              <span class="row">
                <span class="text-muted">✓ Approved</span>
                <button type="button" class="btn btn-small" [attr.aria-label]="'Hide role ' + track.name" (click)="hide(track)">
                  Hide
                </button>
              </span>
            } @else {
              <label
                ><input
                  type="checkbox"
                  [attr.aria-label]="'Select ' + track.name"
                  [checked]="selection.ids().has(track.id)"
                  (change)="selection.toggle(track.id)"
                />
                <strong>{{ track.name }}</strong> <span class="badge">Awaiting approval</span>
                <span class="text-muted">{{ summary(track) }}</span></label
              >
              <button
                type="button"
                class="btn btn-small btn-primary"
                [attr.aria-label]="'Approve role ' + track.name"
                [disabled]="busy()"
                (click)="approve([track.id])"
              >
                Approve
              </button>
            }
          </div>
          @if (writing().get(track.id); as state) {
            <div class="row start">
              @if (!track.topics.length && !isRunning(state)) {
                <button
                  type="button"
                  class="btn btn-small"
                  [attr.aria-label]="'Generate topics for ' + track.name"
                  (click)="generateTopics(track.id)"
                >
                  Generate topics
                </button>
              } @else {
                <app-writing-progress
                  [name]="track.name"
                  [subtopics]="subtopicsOf(state)"
                  [running]="isRunning(state)"
                  [stoppable]="true"
                  (started)="write(track.id)"
                  (stopped)="stop(track.id)"
                />
              }
            </div>
            @if (state.message && !isRunning(state)) {
              <p class="stopped">Stopped: {{ state.message }}</p>
            }
          }
        </section>
      } @empty {
        <p class="text-muted">No roles yet.</p>
      }
    } @else if (!error()) {
      <p class="skeleton" role="status">Loading…</p>
    }
  `,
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
    .start {
      justify-content: flex-start;
      margin-top: 6px;
    }
    .stopped {
      color: var(--negative-text);
      font-size: 0.8rem;
      margin: 4px 0;
    }
  `,
})
export class CatalogRolesComponent {
  private readonly adminService = inject(AdminService);
  private readonly catalogService = inject(CatalogService);
  private readonly toastService = inject(ToastService);
  private readonly status = inject(WritingStatusService);

  protected readonly tracks = signal<AdminCatalogTrack[] | null>(null);
  protected readonly waiting = computed(() => (this.tracks() ?? []).filter((track) => !track.visible));
  protected readonly waitingIds = computed(() => this.waiting().map((track) => track.id));
  protected readonly selection = createSelection();
  protected readonly selected = computed(() => [...this.selection.ids()]);
  protected readonly busy = signal(false);
  protected readonly adding = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly writing = this.status.states;
  protected readonly subtopicsOf = subtopicsOf;
  protected readonly isRunning = isWriting;

  constructor() {
    this.load();
    this.status.refresh();
    effect(() => {
      if (this.status.saved()) {
        untracked(() => this.load());
      }
    });
  }

  protected load(): void {
    this.error.set(null);
    this.catalogService.listCatalogVisibility().subscribe({
      // Waiting ones first, and within each group the newest first.
      next: (tracks) => this.tracks.set([...tracks].sort((a, b) => Number(a.visible) - Number(b.visible) || b.id - a.id)),
      error: (error: unknown) => this.error.set(apiErrorMessage(error, 'Could not load the roles.')),
    });
  }

  protected refresh(): void {
    this.load();
    this.status.refresh();
  }

  protected summary(track: AdminCatalogTrack): string {
    const topics = track.topics.length;
    return `${track.department ? track.department + ' · ' : ''}${topics} ${topics === 1 ? 'topic' : 'topics'}`;
  }

  protected selectAll(all: boolean): void {
    this.selection.set(all ? this.waitingIds() : []);
  }

  protected approve(ids: number[]): void {
    this.save(this.adminService.approveTracks(ids), ids.length === 1 ? 'Role approved.' : `${ids.length} roles approved.`);
  }

  protected hide(track: AdminCatalogTrack): void {
    this.save(this.catalogService.setTrackVisible(track.id, false), `${track.name} is now hidden.`);
  }

  protected generateTopics(trackId: number): void {
    this.status.start(trackId, undefined, true);
  }

  protected write(trackId: number): void {
    this.status.start(trackId);
  }

  protected stop(trackId: number): void {
    this.status.stop(trackId);
  }

  private save(change: Observable<void>, done: string): void {
    this.busy.set(true);
    change.subscribe({
      next: () => {
        this.busy.set(false);
        this.selection.set([]);
        this.toastService.showSuccess(done);
        this.load();
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.toastService.showError(apiErrorMessage(error, 'Could not save the change.'));
        this.load();
      },
    });
  }
}
