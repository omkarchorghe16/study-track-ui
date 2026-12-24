import { Component, DestroyRef, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CatalogRole } from '../../core/models/catalog.models';
import { apiErrorMessage } from '../../core/services/api-error';
import { CatalogService } from '../../core/services/catalog.service';
import { ErrorBannerComponent } from '../../shared/ui/error-banner.component';

/** A question to the AI about which roles to add; the answer goes to the parent as roles to tick. */
@Component({
  selector: 'app-role-suggest-box',
  imports: [ErrorBannerComponent],
  template: `
    <form (submit)="ask($event, question.value)">
      <label for="role-question">Ask AI for more roles</label>
      <div class="actions-row">
        <input
          #question
          id="role-question"
          class="input"
          maxlength="500"
          placeholder="For example: more roles for the Cybersecurity department"
          [disabled]="disabled()"
        />
        <button type="submit" class="btn btn-primary" [disabled]="disabled() || asking()">Ask AI</button>
      </div>
    </form>
    @if (asking()) {
      <p class="skeleton" role="status">Asking the AI…</p>
    }
    @if (error()) {
      <app-error-banner [message]="error()" />
    }
    @if (empty()) {
      <p class="text-muted" role="status">The AI found no roles that are not in the catalog. Try another question.</p>
    }
  `,
  styles: `
    label {
      display: block;
      margin-bottom: 6px;
      font-weight: 700;
    }
    input {
      flex: 1;
      min-width: 220px;
    }
  `,
})
export class RoleSuggestBoxComponent {
  private readonly catalogService = inject(CatalogService);
  private readonly destroyRef = inject(DestroyRef);

  readonly disabled = input(false);
  readonly suggested = output<CatalogRole[]>();

  protected readonly asking = signal(false);
  protected readonly empty = signal(false);
  protected readonly error = signal<string | null>(null);

  protected ask(event: Event, text: string): void {
    event.preventDefault();
    const question = text.trim();
    if (!question || this.asking()) {
      return;
    }
    this.asking.set(true);
    this.empty.set(false);
    this.error.set(null);
    this.catalogService
      .suggestRoles(question)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (roles) => {
          this.asking.set(false);
          this.empty.set(!roles.length);
          this.suggested.emit(roles);
        },
        error: (error: unknown) => {
          this.asking.set(false);
          this.error.set(apiErrorMessage(error, 'Could not ask the AI.'));
        },
      });
  }
}
