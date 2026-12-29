import { Component, WritableSignal, computed, inject, input, output, signal } from '@angular/core';
import { catchError, concatMap, forkJoin, from, of, tap, toArray } from 'rxjs';
import { CatalogRoleSummary, CatalogTopic } from '../../core/models/catalog.models';
import { apiErrorMessage } from '../../core/services/api-error';
import { CatalogService } from '../../core/services/catalog.service';
import { ErrorBannerComponent } from '../../shared/ui/error-banner.component';

/**
 * "Who are you?": pick the roles you are preparing for, saved at once, and, where topics are shown, add their topics. Picked roles are highlighted and
 * come first on the next visit (where topics are shown, they are also buttons beside the search box); the buttons keep their places while you click. Every role in the database is listed;
 * one not approved yet can be picked, and its topics appear once it is.
 */
@Component({
  selector: 'app-role-picker',
  imports: [ErrorBannerComponent],
  templateUrl: './role-picker.component.html',
  styleUrl: './role-picker.component.scss',
})
export class RolePickerComponent {
  private readonly catalog = inject(CatalogService);

  /** Off, picking a role only saves it: no topics are offered below. */
  readonly showTopics = input(true);
  /** Emitted after at least one topic was added. */
  readonly done = output<void>();
  /** Emitted after the picked roles changed on the server, so lists ordered by them can reload. */
  readonly prioritised = output<void>();

  protected readonly tracks = signal<CatalogRoleSummary[] | null>(null);
  protected readonly filter = signal('');
  protected readonly matching = computed(() => {
    const words = this.filter().trim().toLowerCase();
    return (this.tracks() ?? []).filter((track) => track.name.toLowerCase().includes(words));
  });
  protected readonly preferred = signal<ReadonlySet<number>>(new Set());
  /** Roles whose change is still being saved. */
  protected readonly saving = signal<ReadonlySet<number>>(new Set());
  protected readonly preferredTracks = computed(() => (this.tracks() ?? []).filter((track) => this.preferred().has(track.id)));
  protected readonly trackId = signal<number | null>(null);
  /** The name of the role on show when it is not approved yet. */
  protected readonly waiting = computed(() => this.tracks()?.find((track) => track.id === this.trackId() && !track.ready)?.name ?? null);
  protected readonly topics = signal<CatalogTopic[] | null>(null);
  protected readonly selected = signal<ReadonlySet<number>>(new Set());
  protected readonly adding = signal(false);
  protected readonly added = signal(0);
  protected readonly error = signal<string | null>(null);
  private readonly chosen = computed(() => (this.topics() ?? []).filter((topic) => this.selected().has(topic.id)));

  constructor() {
    forkJoin([this.catalog.listRoles(), this.catalog.listPreferredRoles().pipe(catchError(() => of<number[]>([])))]).subscribe({
      next: ([roles, preferred]) => {
        // Picked roles first, then the ones ready to use.
        const rank = (role: CatalogRoleSummary) => Number(preferred.includes(role.id)) * 2 + Number(role.ready);
        this.tracks.set([...roles].sort((a, b) => rank(b) - rank(a)));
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
    if (picked && this.showTopics()) {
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
    if (this.waiting()) {
      return;
    }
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
