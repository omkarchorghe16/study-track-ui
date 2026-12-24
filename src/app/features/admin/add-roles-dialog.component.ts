import { Component, DestroyRef, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subscription } from 'rxjs';
import { CatalogRole } from '../../core/models/catalog.models';
import { apiErrorMessage } from '../../core/services/api-error';
import { CatalogService } from '../../core/services/catalog.service';
import { RoleProgressService } from '../../core/services/role-progress.service';
import { DialogComponent } from '../../shared/components/dialog/dialog.component';
import { ErrorBannerComponent } from '../../shared/ui/error-banner.component';
import { RoleSuggestBoxComponent } from './role-suggest-box.component';

function byDepartment(roles: CatalogRole[]): { name: string; roles: CatalogRole[] }[] {
  const groups = new Map<string, CatalogRole[]>();
  for (const role of roles) {
    groups.set(role.department, [...(groups.get(role.department) ?? []), role]);
  }
  return [...groups].map(([name, grouped]) => ({ name, roles: grouped }));
}

/** Pick listed or AI-suggested roles, by department; they are saved at once and the AI writes their topics afterwards. */
@Component({
  selector: 'app-add-roles-dialog',
  imports: [DialogComponent, ErrorBannerComponent, RoleSuggestBoxComponent],
  template: `
    <app-dialog [open]="open()" [wide]="true" heading="Add roles" (closed)="close()">
      @if (open()) {
        <app-role-suggest-box [disabled]="saving()" (suggested)="addSuggestions($event)" />
      }
      @if (error()) {
        <app-error-banner [message]="error()" [retryable]="!roles()" (retry)="loadRoles()" />
      }
      @if (roles()) {
        <p class="text-muted">
          Roles are saved first, then the AI writes their topics in the background. Approve them to show them to learners.
        </p>
        @if (everyRole().length) {
          <label class="all">
            <input
              type="checkbox"
              [checked]="allSelected(everyRole())"
              [indeterminate]="partlySelected(everyRole())"
              [disabled]="saving()"
              (change)="toggleAll(everyRole())"
            />
            Select all ({{ everyRole().length }} roles)
          </label>
        }
        <div class="list">
          @for (section of sections(); track section.title) {
            <h3>{{ section.title }}</h3>
            @for (group of section.groups; track group.name) {
              <fieldset [disabled]="saving()">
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
      @if (saving()) {
        <p class="skeleton" role="status">Saving {{ selected().size }} {{ selected().size === 1 ? 'role' : 'roles' }}…</p>
      }
      <div class="actions-row end">
        <button type="button" class="btn btn-ghost" [disabled]="saving()" (click)="close()">Cancel</button>
        <button type="button" class="btn btn-primary" [disabled]="saving() || !selected().size" (click)="submit()">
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
  private readonly progressService = inject(RoleProgressService);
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
  protected readonly selected = signal<ReadonlySet<string>>(new Set());
  protected readonly saving = signal(false);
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
    if (!this.saving()) {
      this.request?.unsubscribe();
      this.closed.emit();
    }
  }

  /** One call saves every picked role; the popup then closes and the progress panel takes over. */
  protected submit(): void {
    const roles = this.everyRole().filter((role) => this.selected().has(role.name));
    this.error.set(null);
    this.saving.set(true);
    this.catalogService
      .addRoles(roles)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (saved) => {
          this.saving.set(false);
          this.progressService.follow(saved);
          this.added.emit();
          this.closed.emit();
        },
        error: (error: unknown) => {
          this.saving.set(false);
          this.error.set(apiErrorMessage(error, 'Could not save the roles.'));
        },
      });
  }
}
