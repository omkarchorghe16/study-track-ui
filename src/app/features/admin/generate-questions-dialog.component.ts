import { Component, computed, effect, input, output, signal, untracked } from '@angular/core';
import { SubtopicRow } from '../../core/models/admin.models';
import { DialogComponent } from '../../shared/components/dialog/dialog.component';

const CHOICES = [10, 20, 30, 40, 50, 100, 200];
const MOST = 200;

/** Asks how many questions the AI should write for a subtopic. */
@Component({
  selector: 'app-generate-questions-dialog',
  imports: [DialogComponent],
  template: `
    <app-dialog [open]="!!subtopic()" heading="Generate questions" (closed)="closed.emit()">
      @if (subtopic(); as target) {
        <p class="text-muted">{{ target.role }} › {{ target.topic }} › {{ target.path }}</p>
        <label class="field"
          ><span>How many questions</span>
          <select #choice (change)="pick(choice.value)">
            @for (each of choices; track each) {
              <option [value]="each" [selected]="!other() && each === count()">{{ each }}</option>
            }
            <option value="other" [selected]="other()">Another number</option>
          </select>
        </label>
        @if (other()) {
          <label class="field"
            ><span>Number, up to {{ most }}</span>
            <input #typed type="number" min="1" [max]="most" [value]="count() || ''" (input)="count.set(typed.valueAsNumber)" />
          </label>
        }
        <p class="text-muted">
          Questions the topic already has are left out, so you may get fewer. They wait for your approval, and every 20 use one AI call of
          the day's limit.
        </p>
        <div class="actions-row end">
          <button type="button" class="btn" (click)="closed.emit()">Cancel</button>
          <button type="button" class="btn btn-primary" [disabled]="!valid()" (click)="generate.emit(count())">Generate</button>
        </div>
      }
    </app-dialog>
  `,
  styles: `
    .end {
      justify-content: flex-end;
    }
  `,
})
export class GenerateQuestionsDialogComponent {
  /** The subtopic to write for; null keeps the dialog closed. */
  readonly subtopic = input<SubtopicRow | null>(null);
  readonly generate = output<number>();
  readonly closed = output<void>();

  protected readonly choices = CHOICES;
  protected readonly most = MOST;
  protected readonly count = signal(CHOICES[0]);
  protected readonly other = signal(false);
  protected readonly valid = computed(() => Number.isInteger(this.count()) && this.count() >= 1 && this.count() <= MOST);

  constructor() {
    effect(() => {
      if (this.subtopic()) {
        untracked(() => {
          this.count.set(CHOICES[0]);
          this.other.set(false);
        });
      }
    });
  }

  protected pick(value: string): void {
    this.other.set(value === 'other');
    if (value !== 'other') {
      this.count.set(Number(value));
    }
  }
}
