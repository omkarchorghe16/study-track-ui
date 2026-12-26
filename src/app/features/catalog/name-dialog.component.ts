import { Component, effect, input, output, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Observable } from 'rxjs';
import { apiErrorMessage } from '../../core/services/api-error';
import { DialogComponent } from '../../shared/components/dialog/dialog.component';

/** A popup with one name field. It closes once the name is saved; a failure keeps it open and says why. */
@Component({
  selector: 'app-name-dialog',
  imports: [DialogComponent, FormsModule],
  template: `
    <app-dialog [open]="open()" [heading]="heading()" (closed)="closed.emit()">
      <form (ngSubmit)="submit()">
        @if (error()) {
          <p class="form-error" role="alert">{{ error() }}</p>
        }
        <label class="field"
          ><span>{{ label() }}</span>
          <input name="name" [(ngModel)]="name" required [maxlength]="maxLength()" autocomplete="off" />
        </label>
        <div class="actions-row end">
          <button type="button" class="btn" (click)="closed.emit()">Cancel</button>
          <button
            type="submit"
            class="btn"
            [class.btn-primary]="!action()"
            [class.btn-success]="!!action()"
            [disabled]="saving() || !name().trim()"
          >
            {{ saving() ? 'Saving…' : action() || 'Save' }}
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
export class NameDialogComponent {
  readonly open = input(false);
  readonly heading = input.required<string>();
  readonly label = input.required<string>();
  readonly initial = input('');
  readonly maxLength = input(120);
  /** The button for adding something; left out, it is "Save". */
  readonly action = input('');
  readonly save = input.required<(name: string) => Observable<unknown>>();
  readonly saved = output<string>();
  readonly closed = output<void>();

  protected readonly name = signal('');
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  constructor() {
    effect(() => {
      if (this.open()) {
        this.name.set(untracked(this.initial));
        this.error.set(null);
      }
    });
  }

  protected submit(): void {
    const name = this.name().trim();
    if (!name || this.saving()) {
      return;
    }
    this.saving.set(true);
    this.error.set(null);
    this.save()(name).subscribe({
      next: () => {
        this.saving.set(false);
        this.saved.emit(name);
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.error.set(apiErrorMessage(error, 'Could not save.'));
      },
    });
  }
}
