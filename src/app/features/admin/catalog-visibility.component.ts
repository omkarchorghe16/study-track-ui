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
      <fieldset class="card">
        <legend>
          <label><input type="checkbox" [checked]="track.visible" (change)="toggleTrack(track, $event)" /> {{ track.name }}</label>
        </legend>
        <ul>
          @for (topic of track.topics; track topic.id) {
            <li>
              <label
                ><input type="checkbox" [checked]="topic.visible" [disabled]="!track.visible" (change)="toggleTopic(topic, $event)" />
                {{ topic.name }} <span class="text-muted">({{ topic.questionCount }} questions)</span></label
              >
            </li>
          }
        </ul>
      </fieldset>
    }
  `,
  styles: [
    `
      h2 {
        font-size: 1rem;
      }
      fieldset {
        margin: 0 0 14px;
        padding: 12px 16px;
      }
      legend {
        font-weight: 700;
      }
      ul {
        list-style: none;
        margin: 0;
        padding: 0;
        display: grid;
        gap: 8px;
        grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
        font-size: 0.84rem;
      }
      label {
        display: inline-flex;
        gap: 8px;
        align-items: center;
        cursor: pointer;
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

  constructor() {
    this.load();
  }

  protected load(): void {
    this.loading.set(this.tracks().length === 0);
    this.loadError.set(null);
    this.catalogService.listCatalogVisibility().subscribe({
      next: (tracks) => {
        this.tracks.set(tracks);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.loadError.set(apiErrorMessage(error, 'Could not load the catalog settings.'));
      },
    });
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
