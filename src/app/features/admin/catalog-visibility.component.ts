import { Component, inject, signal } from '@angular/core';
import { AdminCatalogTopic, AdminCatalogTrack } from '../../core/models/catalog.models';
import { apiErrorMessage } from '../../core/services/api-error';
import { CatalogService } from '../../core/services/catalog.service';
import { ToastService } from '../../core/services/toast.service';
import { ErrorBannerComponent } from '../../shared/ui/error-banner.component';

/** Approve (show) or reject (hide) catalog tracks and topics. A change is saved at once. */
@Component({
  selector: 'app-catalog-visibility',
  imports: [ErrorBannerComponent],
  standalone: true,
  template: `
    <h2>Approve roles and topics</h2>
    <p class="text-muted">
      New roles and topics arrive unticked. Tick one to approve it; leave it unticked to reject it. Unticked ones are hidden from the
      catalog; topics people already added stay.
    </p>
    @if (loadError()) {
      <app-error-banner [message]="loadError()" [retryable]="true" (retry)="load()" />
    }
    @if (loading()) {
      <p class="skeleton" role="status">Loading…</p>
    }
    @for (track of tracks(); track track.id) {
      <section class="card role">
        <div class="head">
          <input
            type="checkbox"
            [attr.aria-label]="'Approve ' + track.name"
            [checked]="track.visible"
            (change)="toggleTrack(track, $event)"
          />
          <button
            type="button"
            [attr.aria-expanded]="open().has(track.id)"
            [attr.aria-controls]="'role-' + track.id"
            (click)="toggle(track.id)"
          >
            <span aria-hidden="true">{{ open().has(track.id) ? '▾' : '▸' }}</span>
            <strong>{{ track.name }}</strong>
            <span class="text-muted">{{ approved(track) }} of {{ track.topics.length }} topics approved</span>
          </button>
        </div>
        <ul [id]="'role-' + track.id" [hidden]="!open().has(track.id)">
          @for (topic of track.topics; track topic.id) {
            <li>
              <label
                ><input type="checkbox" [checked]="topic.visible" [disabled]="!track.visible" (change)="toggleTopic(topic, $event)" />
                {{ topic.name }} <span class="text-muted">({{ topic.questionCount }} questions)</span></label
              >
            </li>
          }
        </ul>
      </section>
    }
  `,
  styles: [
    `
      h2 {
        font-size: 1rem;
      }
      .role {
        margin-bottom: 10px;
        padding: 10px 16px;
      }
      .head,
      label {
        display: flex;
        gap: 8px;
        align-items: center;
        cursor: pointer;
      }
      button {
        flex: 1;
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        padding: 4px 0;
        border: 0;
        background: none;
        color: inherit;
        font: inherit;
        text-align: left;
        cursor: pointer;
      }
      ul {
        list-style: none;
        margin: 8px 0 4px;
        padding: 0;
        display: grid;
        gap: 8px;
        grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
        font-size: 0.84rem;
      }
      ul[hidden] {
        display: none;
      }
    `,
  ],
})
export class CatalogVisibilityComponent {
  private readonly catalogService = inject(CatalogService);
  private readonly toastService = inject(ToastService);

  protected readonly tracks = signal<AdminCatalogTrack[]>([]);
  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);
  /** Expanded roles: at first those with something left to approve. */
  protected readonly open = signal<ReadonlySet<number>>(new Set());

  constructor() {
    this.load();
  }

  protected load(): void {
    this.loading.set(this.tracks().length === 0);
    this.loadError.set(null);
    this.catalogService.listCatalogVisibility().subscribe({
      next: (tracks) => {
        this.expandUnapproved(tracks);
        this.tracks.set(tracks);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.loadError.set(apiErrorMessage(error, 'Could not load the catalog settings.'));
      },
    });
  }

  protected toggle(trackId: number): void {
    const open = new Set(this.open());
    if (!open.delete(trackId)) {
      open.add(trackId);
    }
    this.open.set(open);
  }

  protected approved(track: AdminCatalogTrack): number {
    return track.topics.filter((topic) => topic.visible).length;
  }

  /** Opens a role that has something unapproved and closes it once everything is; otherwise it stays as the admin left it. */
  private expandUnapproved(tracks: AdminCatalogTrack[]): void {
    const complete = (track: AdminCatalogTrack) => track.visible && this.approved(track) === track.topics.length;
    const before = new Map(this.tracks().map((track) => [track.id, complete(track)]));
    const open = new Set(this.open());
    for (const track of tracks) {
      if (!complete(track) && before.get(track.id) !== false) {
        open.add(track.id);
      } else if (complete(track) && before.get(track.id) === false) {
        open.delete(track.id);
      }
    }
    this.open.set(open);
  }

  protected toggleTrack(track: AdminCatalogTrack, event: Event): void {
    const visible = (event.target as HTMLInputElement).checked;
    this.catalogService.setTrackVisible(track.id, visible).subscribe({
      next: () => this.saved(track.name, visible),
      error: (error: unknown) => this.failed(error),
    });
  }

  protected toggleTopic(topic: AdminCatalogTopic, event: Event): void {
    const visible = (event.target as HTMLInputElement).checked;
    this.catalogService.setTopicVisible(topic.id, visible).subscribe({
      next: () => this.saved(topic.name, visible),
      error: (error: unknown) => this.failed(error),
    });
  }

  private saved(name: string, visible: boolean): void {
    this.toastService.showSuccess(`${name} is now ${visible ? 'shown' : 'hidden'}.`);
    this.load();
  }

  private failed(error: unknown): void {
    this.toastService.showError(apiErrorMessage(error, 'Could not save the change.'));
    this.load();
  }
}
