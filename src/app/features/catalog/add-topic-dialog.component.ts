import { Component, effect, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { apiErrorMessage } from '../../core/services/api-error';
import { CatalogService } from '../../core/services/catalog.service';
import { DialogComponent } from '../../shared/components/dialog/dialog.component';

/** Admin only: adds a topic to a role. It is visible at once, with nothing to approve. */
@Component({
  selector: 'app-add-topic-dialog',
  imports: [DialogComponent, FormsModule],
  template: `
    <app-dialog [open]="open()" [heading]="'Add a topic to ' + roleName()" (closed)="closed.emit()">
      <form (ngSubmit)="save()">
        @if (error()) {
          <p class="form-error" role="alert">{{ error() }}</p>
        }
        <label class="field"
          ><span>Topic name</span>
          <input name="name" [(ngModel)]="name" required maxlength="120" autocomplete="off" />
        </label>
        <label class="field"
          ><span>Description (optional)</span>
          <textarea name="description" [(ngModel)]="description" maxlength="1000" rows="3"></textarea>
        </label>
        <div class="actions-row end">
          <button type="button" class="btn" (click)="closed.emit()">Cancel</button>
          <button type="submit" class="btn btn-success" [disabled]="saving() || !name().trim()">
            {{ saving() ? 'Adding…' : 'Add topic' }}
          </button>
        </div>
      </form>
    </app-dialog>
  `,
  styles: `
    .end {
      justify-content: flex-end;
    }
  `,
})
export class AddTopicDialogComponent {
  private readonly catalogService = inject(CatalogService);

  readonly open = input(false);
  readonly roleId = input.required<number | null>();
  readonly roleName = input('');
  readonly added = output<string>();
  readonly closed = output<void>();

  protected readonly name = signal('');
  protected readonly description = signal('');
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  constructor() {
    effect(() => {
      if (this.open()) {
        this.name.set('');
        this.description.set('');
        this.error.set(null);
      }
    });
  }

  protected save(): void {
    const roleId = this.roleId();
    const name = this.name().trim();
    if (roleId === null || !name || this.saving()) {
      return;
    }
    this.saving.set(true);
    this.error.set(null);
    this.catalogService.addTopic(roleId, name, this.description().trim() || null).subscribe({
      next: () => {
        this.saving.set(false);
        this.added.emit(name);
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.error.set(apiErrorMessage(error, 'Could not add the topic.'));
      },
    });
  }
}
