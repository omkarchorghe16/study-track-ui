import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { EMPTY, Subscription, catchError, concatMap, from, map, of, takeWhile, toArray } from 'rxjs';
import { CatalogRole } from '../../core/models/catalog.models';
import { apiErrorMessage } from '../../core/services/api-error';
import { CatalogService } from '../../core/services/catalog.service';
import { ToastService } from '../../core/services/toast.service';
import { DialogComponent } from '../../shared/components/dialog/dialog.component';
import { ErrorBannerComponent } from '../../shared/ui/error-banner.component';
import { RoleSuggestBoxComponent } from './role-suggest-box.component';

interface AddResult {
  role: CatalogRole;
  failure: string | null;
  limitReached: boolean;
}

function byDepartment(roles: CatalogRole[]): { name: string; roles: CatalogRole[] }[] {
  const groups = new Map<string, CatalogRole[]>();
  for (const role of roles) {
    groups.set(role.department, [...(groups.get(role.department) ?? []), role]);
  }
  return [...groups].map(([name, grouped]) => ({ name, roles: grouped }));
}

/** Pick listed or AI-suggested roles, by department; the AI writes each one's topics and it then waits for approval. */
@Component({
  selector: 'app-add-roles-dialog',
  imports: [DialogComponent, ErrorBannerComponent, RoleSuggestBoxComponent],
  template: `
    <app-dialog [open]="open()" [wide]="true" heading="Add roles" (closed)="close()">
      @if (open()) {
        <app-role-suggest-box [disabled]="adding() !== null" (suggested)="addSuggestions($event)" />
      }
      @if (error()) {
        <app-error-banner [message]="error()" [retryable]="!roles()" (retry)="loadRoles()" />
      }
      @if (roles()) {
        <p class="text-muted">The AI writes the topics of each role you add. They are shown to learners once you approve.</p>
        @if (everyRole().length) {
          <label class="all">
            <input
              type="checkbox"
              [checked]="allSelected(everyRole())"
              [indeterminate]="partlySelected(everyRole())"
              [disabled]="adding() !== null"
              (change)="toggleAll(everyRole())"
            />
            Select all ({{ everyRole().length }} roles)
          </label>
        }
        <div class="list">
          @for (section of sections(); track section.title) {
            <h3>{{ section.title }}</h3>
            @for (group of section.groups; track group.name) {
              <fieldset [disabled]="adding() !== null">
                <legend>
                  <label>
                    <input
                      type="checkbox"
                      [checked]="allSelected(group.roles)"
                      [indeterminate]="partlySelected(group.roles)"
                      (change)="toggleAll(group.roles)"
                    />
                    {{ group.name }}
                  </label>
                </legend>
                @for (role of group.roles; track role.name) {
                  <label
                    ><input type="checkbox" [checked]="selected().has(role.name)" (change)="toggle(role.name)" /> {{ role.name }}</label
                  >
                }
              </fieldset>
            }
          } @empty {
            <p class="text-muted">Every listed role is in the catalog. Ask AI for more.</p>
          }
        </div>
      } @else if (!error()) {
        <p class="skeleton" role="status">Loading the roles…</p>
      }
      @if (adding() !== null) {
        <p role="status">Writing topics for {{ adding() }}…</p>
      } @else if (selected().size > 5) {
        <p class="text-muted">Each role is one AI call, so this takes a while. You can stop after any role.</p>
      }
      <div class="actions-row end">
        @if (adding() !== null) {
          <button type="button" class="btn btn-ghost" [disabled]="stopping()" (click)="stopping.set(true)">
            {{ stopping() ? 'Stopping after this role…' : 'Stop' }}
          </button>
        } @else {
          <button type="button" class="btn btn-ghost" (click)="close()">Cancel</button>
        }
        <button type="button" class="btn btn-primary" [disabled]="adding() !== null || !selected().size" (click)="submit()">
          Add {{ selected().size }} {{ selected().size === 1 ? 'role' : 'roles' }}
        </button>
      </div>
    </app-dialog>
  `,
  styles: `
    .list {
      max-height: 48vh;
      overflow: auto;
    }
    h3 {
      font-size: 0.9rem;
    }
    .all {
      margin-bottom: 12px;
      font-weight: 700;
    }
    fieldset {
      border: 0;
      margin: 0 0 14px;
      padding: 0;
      display: grid;
      gap: 6px;
      grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
    }
    legend {
      margin-bottom: 8px;
      font-weight: 700;
    }
    label {
      display: flex;
      gap: 8px;
      align-items: baseline;
      cursor: pointer;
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

  protected readonly roles = signal<CatalogRole[] | null>(null);
  private readonly suggestions = signal<CatalogRole[]>([]);
  /** Suggestions first; a role the AI proposed is not repeated under the listed ones. */
  protected readonly sections = computed(() => {
    const suggested = this.suggestions();
    const names = new Set(suggested.map((role) => role.name.toLowerCase()));
    const listed = (this.roles() ?? []).filter((role) => !names.has(role.name.toLowerCase()));
    return [
      { title: 'Suggested by AI', groups: byDepartment(suggested) },
      { title: 'Listed roles', groups: byDepartment(listed) },
    ].filter((section) => section.groups.length);
  });
  protected readonly everyRole = computed(() => this.sections().flatMap((section) => section.groups.flatMap((group) => group.roles)));
  protected readonly stopping = signal(false);
  protected readonly selected = signal<ReadonlySet<string>>(new Set());
  /** The role whose topics are being written. */
  protected readonly adding = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);
  private request?: Subscription;

  constructor() {
    // Load when the dialog opens, so roles added since are left out.
    effect(() => {
      if (this.open()) {
        untracked(() => this.loadRoles());
      }
    });
  }

  protected loadRoles(): void {
    this.request?.unsubscribe();
    this.roles.set(null);
    this.suggestions.set([]);
    this.selected.set(new Set());
    this.error.set(null);
    this.request = this.catalogService
      .listAvailableRoles()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (roles) => this.roles.set(roles),
        error: (error: unknown) => this.error.set(apiErrorMessage(error, 'Could not load the roles.')),
      });
  }

  protected toggle(name: string): void {
    const next = new Set(this.selected());
    if (!next.delete(name)) {
      next.add(name);
    }
    this.selected.set(next);
  }

  protected allSelected(roles: CatalogRole[]): boolean {
    return roles.every((role) => this.selected().has(role.name));
  }

  protected partlySelected(roles: CatalogRole[]): boolean {
    return !this.allSelected(roles) && roles.some((role) => this.selected().has(role.name));
  }

  /** Ticks all of them, or unticks them when all are ticked already. */
  protected toggleAll(roles: CatalogRole[]): void {
    const on = !this.allSelected(roles);
    const next = new Set(this.selected());
    for (const role of roles) {
      if (on) {
        next.add(role.name);
      } else {
        next.delete(role.name);
      }
    }
    this.selected.set(next);
  }

  /** Earlier suggestions stay, so their ticks are not lost. */
  protected addSuggestions(roles: CatalogRole[]): void {
    const known = new Set(this.suggestions().map((role) => role.name.toLowerCase()));
    this.suggestions.update((list) => [...list, ...roles.filter((role) => !known.has(role.name.toLowerCase()))]);
  }

  /** Escape and ✕ wait while roles are being saved. */
  protected close(): void {
    if (this.adding() === null) {
      this.request?.unsubscribe();
      this.closed.emit();
    }
  }

  /** One role at a time for the provider's rate limit; a failure does not stop the others, but a used-up limit does. */
  protected submit(): void {
    const roles = this.everyRole().filter((role) => this.selected().has(role.name));
    this.error.set(null);
    this.stopping.set(false);
    this.adding.set(roles[0].name);
    from(roles)
      .pipe(
        concatMap((role, index) => {
          if (this.stopping()) {
            return EMPTY;
          }
          this.adding.set(`${role.name} (${index + 1} of ${roles.length})`);
          return this.catalogService.addRole(role.name, role.department).pipe(
            map((): AddResult => ({ role, failure: null, limitReached: false })),
            catchError((error: unknown) =>
              of<AddResult>({
                role,
                failure: apiErrorMessage(error, `Could not add ${role.name}.`),
                limitReached: error instanceof HttpErrorResponse && error.status === 429,
              }),
            ),
          );
        }),
        takeWhile((result) => !result.limitReached, true),
        toArray(),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((results) => this.finish(roles, results));
  }

  /** Roles that failed or were not reached stay ticked. */
  private finish(wanted: CatalogRole[], results: AddResult[]): void {
    this.adding.set(null);
    const saved = results.filter((result) => !result.failure).map((result) => result.role.name);
    const failures = results.flatMap((result) => (result.failure ? [`${result.role.name}: ${result.failure}`] : []));
    if (saved.length) {
      this.toastService.showSuccess(`Added ${saved.join(', ')}. Approve to show.`);
      this.added.emit();
    }
    const left = wanted.filter((role) => !saved.includes(role.name)).map((role) => role.name);
    if (!left.length) {
      this.closed.emit();
      return;
    }
    this.error.set(failures.length ? failures.join(' ') : null);
    this.roles.update((list) => list?.filter((role) => !saved.includes(role.name)) ?? null);
    this.suggestions.update((list) => list.filter((role) => !saved.includes(role.name)));
    this.selected.set(new Set(left));
  }
}
