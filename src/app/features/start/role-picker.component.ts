import { Component, WritableSignal, computed, inject, output, signal } from '@angular/core';
import { catchError, concatMap, from, of, tap, toArray } from 'rxjs';
import { CatalogTopic, CatalogTrack } from '../../core/models/catalog.models';
import { apiErrorMessage } from '../../core/services/api-error';
import { CatalogService } from '../../core/services/catalog.service';
import { ErrorBannerComponent } from '../../shared/ui/error-banner.component';

/**
 * "Who are you?": pick the roles you are preparing for, saved at once, and add their topics. Picked roles are highlighted
 * and come first on the next visit; the buttons keep their places while you click.
 */
@Component({
  selector: 'app-role-picker',
  imports: [ErrorBannerComponent],
  template: `
    <div class="card picker">
      <h2 id="role-heading">Who are you preparing to be?</h2>
      <p class="text-muted hint">Pick one or more roles. Their topics are listed first for you.</p>
      @if (error()) {
        <app-error-banner [message]="error()" />
      }
      @if (tracks(); as list) {
        <div class="roles" role="group" aria-labelledby="role-heading">
          @for (track of list; track track.id) {
            <button
              type="button"
              class="btn"
              [class.btn-primary]="preferred().has(track.id)"
              [attr.aria-pressed]="preferred().has(track.id)"
              [disabled]="adding() || saving().has(track.id)"
              (click)="togglePreferred(track.id)"
            >
              @if (preferred().has(track.id)) {
                <span aria-hidden="true">✓</span>
              }
              {{ track.name }}
            </button>
          }
        </div>
      } @else if (!error()) {
        <p class="skeleton" role="status">Loading the roles…</p>
      }
      @if (preferredTracks().length) {
        <div class="shown" role="group" aria-label="Show the topics of">
          <span class="text-muted">Show topics of</span>
          @for (track of preferredTracks(); track track.id) {
            <button
              type="button"
              class="btn btn-small"
              [class.current]="track.id === trackId()"
              [disabled]="adding()"
              (click)="choose(track.id)"
            >
              {{ track.name }}
            </button>
          }
        </div>
      }
      @if (topics(); as list) {
        <fieldset [disabled]="adding()">
          <legend>Topics to add</legend>
          @for (topic of list; track topic.id) {
            <label class="check">
              <input
                type="checkbox"
                [checked]="topic.copiedTopicId || selected().has(topic.id)"
                [disabled]="!!topic.copiedTopicId"
                (change)="toggle(topic.id)"
              />
              <span
                >{{ topic.name }} <small class="text-muted">{{ describe(topic) }}</small></span
              >
            </label>
          }
        </fieldset>
        <button type="button" class="btn btn-primary" [disabled]="adding() || !selected().size" (click)="add()">
          {{ adding() ? 'Adding ' + added() + ' of ' + selected().size + '…' : 'Add ' + selected().size + ' topics' }}
        </button>
      }
    </div>
  `,
  styles: `
    .picker {
      padding: 20px;
    }
    .roles {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
    .hint {
      margin-top: -6px;
    }
    .shown {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
      margin-top: 16px;
      font-size: 0.8rem;
    }
    .shown .current {
      border-color: var(--primary);
    }
    fieldset {
      border: 0;
      margin: 16px 0;
      padding: 0;
      display: grid;
      gap: 8px;
      grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
    }
    legend {
      margin-bottom: 8px;
    }
    .check {
      display: flex;
      gap: 8px;
      align-items: baseline;
    }
  `,
})
export class RolePickerComponent {
  private readonly catalog = inject(CatalogService);

  /** Emitted after at least one topic was added. */
  readonly done = output<void>();
  /** Emitted after the picked roles changed on the server, so lists ordered by them can reload. */
  readonly prioritised = output<void>();

  protected readonly tracks = signal<CatalogTrack[] | null>(null);
  protected readonly preferred = signal<ReadonlySet<number>>(new Set());
  /** Roles whose change is still being saved. */
  protected readonly saving = signal<ReadonlySet<number>>(new Set());
  protected readonly preferredTracks = computed(() => (this.tracks() ?? []).filter((track) => this.preferred().has(track.id)));
  protected readonly trackId = signal<number | null>(null);
  protected readonly topics = signal<CatalogTopic[] | null>(null);
  protected readonly selected = signal<ReadonlySet<number>>(new Set());
  protected readonly adding = signal(false);
  protected readonly added = signal(0);
  protected readonly error = signal<string | null>(null);
  private readonly chosen = computed(() => (this.topics() ?? []).filter((topic) => this.selected().has(topic.id)));

  constructor() {
    this.catalog.listTracksPreferredFirst().subscribe({
      next: ({ tracks, preferred }) => {
        this.tracks.set(tracks);
        this.preferred.set(new Set(preferred));
      },
      error: (error: unknown) => this.error.set(apiErrorMessage(error, 'Could not load the roles.')),
    });
  }

  /** Saves the pick at once; picking a role also shows its topics. A failed save puts the button back. */
  protected togglePreferred(trackId: number): void {
    const picked = !this.preferred().has(trackId);
    this.mark(this.preferred, trackId, picked);
    this.mark(this.saving, trackId, true);
    if (picked) {
      this.choose(trackId);
    } else if (this.trackId() === trackId) {
      this.trackId.set(null);
      this.topics.set(null);
    }
    this.catalog.setPreferredRole(trackId, picked).subscribe({
      next: () => {
        this.mark(this.saving, trackId, false);
        this.prioritised.emit();
      },
      error: (error: unknown) => {
        this.mark(this.saving, trackId, false);
        this.mark(this.preferred, trackId, !picked);
        this.error.set(apiErrorMessage(error, 'Could not save your role.'));
      },
    });
  }

  private mark(ids: WritableSignal<ReadonlySet<number>>, id: number, present: boolean): void {
    ids.update((current) => {
      const next = new Set(current);
      if (present) {
        next.add(id);
      } else {
        next.delete(id);
      }
      return next;
    });
  }

  protected choose(trackId: number): void {
    this.trackId.set(trackId);
    this.topics.set(null);
    this.error.set(null);
    this.catalog.listTrackTopics(trackId).subscribe({
      next: (topics) => {
        if (this.trackId() !== trackId) {
          return;
        }
        this.topics.set(topics);
        this.selected.set(new Set(topics.filter((topic) => !topic.copiedTopicId).map((topic) => topic.id)));
      },
      error: (error: unknown) => this.error.set(apiErrorMessage(error, 'Could not load the topics.')),
    });
  }

  protected describe(topic: CatalogTopic): string {
    if (topic.copiedTopicId) {
      return 'already added';
    }
    return topic.questionCount ? `${topic.questionCount} questions` : 'no approved questions yet';
  }

  protected toggle(id: number): void {
    const next = new Set(this.selected());
    if (!next.delete(id)) {
      next.add(id);
    }
    this.selected.set(next);
  }

  /** One at a time; a topic that cannot be added does not stop the others. */
  protected add(): void {
    const failures: string[] = [];
    this.adding.set(true);
    this.added.set(0);
    this.error.set(null);
    from(this.chosen())
      .pipe(
        concatMap((topic) =>
          this.catalog.enrollInTopic(topic.id).pipe(
            tap(() => this.added.update((count) => count + 1)),
            catchError((error: unknown) => {
              failures.push(apiErrorMessage(error, `Could not add ${topic.name}.`));
              return of(null);
            }),
          ),
        ),
        toArray(),
      )
      .subscribe(() => {
        this.adding.set(false);
        const count = this.added();
        this.choose(this.trackId()!);
        if (failures.length) {
          this.error.set(failures.join(' '));
        } else if (count) {
          this.done.emit();
        }
      });
  }
}
