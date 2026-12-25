import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { Observable } from 'rxjs';
import { AdminCatalogTrack, RoleWriting } from '../../core/models/catalog.models';
import { AdminService } from '../../core/services/admin.service';
import { apiErrorMessage } from '../../core/services/api-error';
import { CatalogService } from '../../core/services/catalog.service';
import { ToastService } from '../../core/services/toast.service';
import { WritingStatusService, isWriting, subtopicsOf } from '../../core/services/writing-status.service';
import { ErrorBannerComponent } from '../../shared/ui/error-banner.component';
import { PagerComponent, pageOf } from '../../shared/ui/pager.component';
import { AddRolesDialogComponent } from './add-roles-dialog.component';
import { ApprovalToolbarComponent } from './approval-toolbar.component';
import { createSelection } from './selection';

/** Every role: those waiting for approval first, newest first. */
@Component({
  selector: 'app-catalog-roles',
  imports: [AddRolesDialogComponent, ApprovalToolbarComponent, ErrorBannerComponent, PagerComponent],
  template: `
    <div class="row">
      <h2>Roles</h2>
      <button type="button" class="btn btn-small btn-primary" (click)="adding.set(true)">Add roles</button>
    </div>
    <app-add-roles-dialog [open]="adding()" (closed)="adding.set(false)" (added)="refresh()" />
    <p class="text-muted">Learners see a role once it is approved. Stop keeps everything already written.</p>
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
      <label class="field"><span>Find a role</span><input #words type="search" (input)="find(words.value)" /></label>
      @for (track of shown(); track track.id) {
        @let state = writing().get(track.id);
        <section class="card">
          <div class="row">
            @if (track.visible) {
              <span
                ><strong>{{ track.name }}</strong
                >&ngsp;<span class="text-muted">{{ summary(track) }} · ✓ Approved</span>
                @if (!track.topics.length) {
                  <span class="badge">No topics</span>
                }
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
            }
            <span class="row">
              @if (state && isRunning(state)) {
                <span class="text-muted" role="status">
                  {{ stopping().has(track.id) ? 'Stopping… saving the answer on its way' : 'Generating…' }}
                </span>
                <button
                  type="button"
                  class="btn btn-small btn-danger"
                  [attr.aria-label]="'Stop writing ' + track.name"
                  [disabled]="stopping().has(track.id)"
                  (click)="stop(track.id)"
                >
                  Stop
                </button>
              } @else {
                @if (state && pending(state)) {
                  <button
                    type="button"
                    class="btn btn-small"
                    [attr.aria-label]="'Write ' + pending(state) + ' pending for ' + track.name"
                    (click)="write(track.id)"
                  >
                    Write {{ pending(state) }} pending
                  </button>
                }
                <button
                  type="button"
                  class="btn btn-small"
                  [attr.aria-label]="'Generate topics for ' + track.name"
                  (click)="generateTopics(track.id)"
                >
                  Generate topics
                </button>
              }
              @if (!track.visible) {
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
            </span>
          </div>
          @if (state?.message && !isRunning(state!)) {
            <p class="stopped">Last run: {{ reason(track, state!.message!) }}</p>
          }
        </section>
      } @empty {
        <p class="text-muted">{{ list.length ? 'No role matches.' : 'No roles yet.' }}</p>
      }
      <app-pager [total]="matching().length" [(page)]="page" label="roles" />
    } @else if (!error()) {
      <p class="skeleton" role="status">Loading…</p>
    }
  `,
  styles: `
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
    .stopped {
      color: var(--negative-text);
      font-size: var(--text-sm);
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
  protected readonly search = signal('');
  protected readonly page = signal(0);
  protected readonly matching = computed(() => {
    const words = this.search().trim().toLowerCase();
    return (this.tracks() ?? []).filter((track) => `${track.name} ${track.department ?? ''}`.toLowerCase().includes(words));
  });
  protected readonly shown = computed(() => pageOf(this.matching(), this.page()));
  protected readonly selection = createSelection();
  protected readonly selected = computed(() => [...this.selection.ids()]);
  protected readonly busy = signal(false);
  protected readonly adding = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly writing = this.status.states;
  protected readonly stopping = this.status.stopping;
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
      // Approved roles with no topics first, then those waiting, and within each group the newest first.
      next: (tracks) => {
        const rank = (track: AdminCatalogTrack) => (!track.visible ? 1 : track.topics.length ? 2 : 0);
        this.tracks.set([...tracks].sort((a, b) => rank(a) - rank(b) || b.id - a.id));
      },
      error: (error: unknown) => this.error.set(apiErrorMessage(error, 'Could not load the roles.')),
    });
  }

  protected find(words: string): void {
    this.search.set(words);
    this.page.set(0);
  }

  protected refresh(): void {
    this.load();
    this.status.refresh();
  }

  protected summary(track: AdminCatalogTrack): string {
    const topics = track.topics.length;
    return `${track.department ? track.department + ' · ' : ''}${topics} ${topics === 1 ? 'topic' : 'topics'}`;
  }

  /** How many parts of the role still have no questions. */
  protected pending(state: RoleWriting): number {
    return subtopicsOf(state).filter((subtopic) => !subtopic.questions).length;
  }

  /** A role with topics fails on one of their parts, whose name is left out here. */
  protected reason(track: AdminCatalogTrack, message: string): string {
    return track.topics.length ? message.replace(/^[^:]*: /, '') : message;
  }

  protected selectAll(all: boolean): void {
    this.selection.set(all ? this.waitingIds() : []);
  }

  protected approve(ids: number[]): void {
    this.save(this.adminService.approveTracks(ids), ids.length === 1 ? 'Role approved.' : `${ids.length} roles approved.`);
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
