import { Component, computed, inject, output, signal } from '@angular/core';
import { catchError, concatMap, from, of, tap, toArray } from 'rxjs';
import { CatalogTopic, CatalogTrack } from '../../core/models/catalog.models';
import { apiErrorMessage } from '../../core/services/api-error';
import { CatalogService } from '../../core/services/catalog.service';
import { ErrorBannerComponent } from '../../shared/ui/error-banner.component';

/** "Who are you?": pick a role from the catalog and add its topics in one go. */
@Component({
  selector: 'app-role-picker',
  imports: [ErrorBannerComponent],
  template: `
    <div class="card picker">
      <h2 id="role-heading">Who are you preparing to be?</h2>
      @if (error()) {
        <app-error-banner [message]="error()" />
      }
      @if (tracks(); as list) {
        <div class="roles" role="group" aria-labelledby="role-heading">
          @for (track of list; track track.id) {
            <button type="button" class="btn" [attr.aria-pressed]="track.id === trackId()" [disabled]="adding()" (click)="choose(track.id)">
              {{ track.name }}
            </button>
          }
        </div>
      } @else if (!error()) {
        <p class="skeleton" role="status">Loading the roles…</p>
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
    .roles [aria-pressed='true'] {
      border-color: var(--primary);
      background: color-mix(in srgb, var(--primary) 16%, transparent);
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

  protected readonly tracks = signal<CatalogTrack[] | null>(null);
  protected readonly trackId = signal<number | null>(null);
  protected readonly topics = signal<CatalogTopic[] | null>(null);
  protected readonly selected = signal<ReadonlySet<number>>(new Set());
  protected readonly adding = signal(false);
  protected readonly added = signal(0);
  protected readonly error = signal<string | null>(null);
  private readonly chosen = computed(() => (this.topics() ?? []).filter((topic) => this.selected().has(topic.id)));

  constructor() {
    this.catalog.listTracks().subscribe({
      next: (tracks) => this.tracks.set(tracks),
      error: (error: unknown) => this.error.set(apiErrorMessage(error, 'Could not load the roles.')),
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
