import { Component, input, linkedSignal, output } from '@angular/core';

/** The options of a multiple choice question. Picking one says at once whether it was right. */
@Component({
  selector: 'app-choice-list',
  template: `
    <ol class="choices" aria-label="Options">
      @for (choice of choices(); track $index) {
        <li>
          <button
            type="button"
            class="btn choice"
            [class.selected]="silent() && picked() === $index"
            [attr.aria-pressed]="silent() ? picked() === $index : null"
            [class.right]="answered() && $index === correct()"
            [class.wrong]="!silent() && picked() === $index && $index !== correct()"
            [disabled]="answered()"
            (click)="pick($index)"
          >
            <b>{{ letter($index) }}</b><span>{{ choice }}</span>
            @if (answered() && $index === correct()) {
              <span class="mark">✓ right</span>
            } @else if (!silent() && picked() === $index) {
              <span class="mark">✗ your pick</span>
            }
          </button>
        </li>
      }
    </ol>
    @if (!silent() && picked() !== null) {
      <p class="verdict" role="status">{{ picked() === correct() ? 'Correct.' : 'Not quite.' }}</p>
    }
  `,
  styleUrl: './choice-list.component.scss',
})
export class ChoiceListComponent {
  readonly choices = input.required<string[]>();
  readonly correct = input.required<number | undefined>();
  /** Shows the right option without a pick, for screens that already show the answer. */
  readonly revealed = input(false);
  /** Keeps the pick without saying whether it is right, and lets it be changed. */
  readonly silent = input(false);
  /** Emits whether the picked option was right. */
  readonly chosen = output<boolean>();
  readonly pickedIndex = output<number>();

  protected readonly picked = linkedSignal<string[], number | null>({ source: this.choices, computation: () => null });

  protected answered(): boolean {
    return this.revealed() || (!this.silent() && this.picked() !== null);
  }

  protected letter(index: number): string {
    return String.fromCharCode(65 + index);
  }

  protected pick(index: number): void {
    this.picked.set(index);
    this.pickedIndex.emit(index);
    this.chosen.emit(index === this.correct());
  }
}
