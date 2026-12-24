import { Component, DestroyRef, effect, inject, input, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subscription, catchError, concatMap, from, map, of, toArray } from 'rxjs';
import { RoleSuggestion } from '../../core/models/catalog.models';
import { apiErrorMessage } from '../../core/services/api-error';
import { CatalogService } from '../../core/services/catalog.service';
import { ToastService } from '../../core/services/toast.service';
import { DialogComponent } from '../../shared/components/dialog/dialog.component';
import { ErrorBannerComponent } from '../../shared/ui/error-banner.component';

/** Pick roles the AI suggests; each is added with its topics and then waits for approval. */
@Component({
  selector: 'app-add-roles-dialog',
  imports: [DialogComponent, ErrorBannerComponent],
  template: `
    <app-dialog [open]="open()" heading="Add roles" (closed)="close()">
      @if (error()) {
        <app-error-banner [message]="error()" [retryable]="!suggestions()" (retry)="suggest()" />
      }
      @if (suggestions(); as list) {
        <fieldset [disabled]="adding() !== null">
          <legend>Roles the catalog does not have yet</legend>
          @for (role of list; track role.name) {
            <label>
              <input type="checkbox" [checked]="selected().has(role.name)" (change)="toggle(role.name)" />
              <span
                ><strong>{{ role.name }}</strong> <small class="text-muted">{{ role.description }}</small></span
              >
            </label>
          } @empty {
            <p class="text-muted">The AI had no other roles to suggest.</p>
          }
        </fieldset>
      } @else if (!error()) {
        <p class="skeleton" role="status">Asking the AI for roles…</p>
      }
      @if (adding() !== null) {
        <p role="status">Writing topics for {{ adding() }}…</p>
      }
      <div class="actions-row end">
        <button type="button" class="btn btn-ghost" [disabled]="adding() !== null" (click)="close()">Cancel</button>
        <button type="button" class="btn btn-primary" [disabled]="adding() !== null || !selected().size" (click)="submit()">
          Add {{ selected().size }} {{ selected().size === 1 ? 'role' : 'roles' }}
        </button>
      </div>
    </app-dialog>
  `,
  styles: `
    fieldset {
      border: 0;
      margin: 0 0 14px;
      padding: 0;
      display: grid;
      gap: 10px;
      max-height: 50vh;
      overflow: auto;
    }
    legend {
      margin-bottom: 10px;
    }
    label {
      display: flex;
      gap: 8px;
      align-items: baseline;
      cursor: pointer;
    }
    small {
      margin-left: 6px;
    }
    .end {
      justify-content: flex-end;
    }
  `,
})
export class AddRolesDialogComponent {
  private readonly catalogService = inject(CatalogService);
  private readonly toastService = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  readonly open = input(false);
  readonly closed = output<void>();
  /** At least one role was saved. */
  readonly added = output<void>();

  protected readonly suggestions = signal<RoleSuggestion[] | null>(null);
  protected readonly selected = signal<ReadonlySet<string>>(new Set());
  /** The role whose topics are being written. */
  protected readonly adding = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);
  private request?: Subscription;

  constructor() {
    // Ask when the dialog opens, not when the page loads: every question to the AI counts against the limit.
    effect(() => {
      if (this.open()) {
        untracked(() => this.suggest());
      }
    });
  }

  protected suggest(): void {
    this.request?.unsubscribe();
    this.suggestions.set(null);
    this.selected.set(new Set());
    this.error.set(null);
    this.request = this.catalogService
      .suggestRoles()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (roles) => this.suggestions.set(roles),
        error: (error: unknown) => this.error.set(apiErrorMessage(error, 'Could not get role suggestions.')),
      });
  }

  protected toggle(name: string): void {
    const next = new Set(this.selected());
    if (!next.delete(name)) {
      next.add(name);
    }
    this.selected.set(next);
  }

  /** Escape and ✕ wait while roles are being saved. */
  protected close(): void {
    if (this.adding() === null) {
      this.request?.unsubscribe();
      this.closed.emit();
    }
  }

  /** One role at a time for the provider's rate limit; one that fails does not stop the others. */
  protected submit(): void {
    const roles = (this.suggestions() ?? []).filter((role) => this.selected().has(role.name));
    this.error.set(null);
    this.adding.set(roles[0].name);
    from(roles)
      .pipe(
        concatMap((role) => {
          this.adding.set(role.name);
          return this.catalogService.addRole(role).pipe(
            map(() => ({ role, failure: null as string | null })),
            catchError((error: unknown) => of({ role, failure: apiErrorMessage(error, `Could not add ${role.name}.`) })),
          );
        }),
        toArray(),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((results) => this.finish(results));
  }

  private finish(results: { role: RoleSuggestion; failure: string | null }[]): void {
    this.adding.set(null);
    const saved = results.filter((result) => !result.failure).map((result) => result.role.name);
    const failures = results.flatMap((result) => (result.failure ? [`${result.role.name}: ${result.failure}`] : []));
    if (saved.length) {
      this.toastService.showSuccess(`Added ${saved.join(', ')}. Approve to show.`);
      this.added.emit();
    }
    if (!failures.length) {
      this.closed.emit();
      return;
    }
    this.error.set(failures.join(' '));
    this.suggestions.update((list) => list?.filter((role) => !saved.includes(role.name)) ?? null);
    this.selected.set(new Set(results.filter((result) => result.failure).map((result) => result.role.name)));
  }
}
