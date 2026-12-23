import { Component, inject, signal } from '@angular/core';
import { AdminCatalogSubject, AdminCatalogTrack } from '../../core/models/catalog.models';
import { apiErrorMessage } from '../../core/services/api-error';
import { CatalogService } from '../../core/services/catalog.service';
import { ToastService } from '../../core/services/toast.service';

/** Show or hide catalog tracks and subjects. A change is saved at once. */
@Component({
  selector: 'app-catalog-visibility',
  standalone: true,
  template: `
    <h2>Catalog visibility</h2>
    <p class="text-muted">Unticked tracks and subjects are hidden from the catalog. Subjects people already added stay.</p>
    @if (loadError()) {
      <p class="load-error" role="alert">{{ loadError() }} <button type="button" class="btn btn-small" (click)="load()">Retry</button></p>
    }
    @if (loading()) {
      <p class="text-muted" role="status">Loading…</p>
    }
    @for (track of tracks(); track track.id) {
      <fieldset class="card">
        <legend>
          <label><input type="checkbox" [checked]="track.visible" (change)="toggleTrack(track, $event)"> {{ track.name }}</label>
        </legend>
        <ul>
          @for (subject of track.subjects; track subject.id) {
            <li>
              <label><input type="checkbox" [checked]="subject.visible" [disabled]="!track.visible" (change)="toggleSubject(subject, $event)">
                {{ subject.name }} <span class="text-muted">({{ subject.questionCount }} questions)</span></label>
            </li>
          }
        </ul>
      </fieldset>
    }
  `,
  styles: [`
    h2{font-size:1rem}fieldset{margin:0 0 14px;padding:12px 16px}legend{font-weight:700}
    ul{list-style:none;margin:0;padding:0;display:grid;gap:8px;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));font-size:.84rem}
    label{display:inline-flex;gap:8px;align-items:center;cursor:pointer}
  `],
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

  protected toggleSubject(subject: AdminCatalogSubject, event: Event): void {
    const visible = (event.target as HTMLInputElement).checked;
    this.catalogService.setSubjectVisible(subject.id, visible).subscribe({
      next: () => this.saved(subject.name, visible),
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
