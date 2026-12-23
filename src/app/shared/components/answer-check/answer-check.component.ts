import { Component, inject, input, linkedSignal, output, signal } from '@angular/core';
import { apiErrorMessage } from '../../../core/services/api-error';
import { ItemsService } from '../../../core/services/items.service';

const LABELS = { CORRECT: 'Looks right', PARTLY: 'Partly there', WRONG: 'Not yet' } as const;

/** Type an answer and have the AI compare it with the stored one. The learner still marks themself. */
@Component({
  selector: 'app-answer-check',
  template: `
    <label class="field"
      ><span>{{ label() }}</span>
      <textarea #box rows="4" maxlength="4000" [value]="text()" (input)="type(box.value)"></textarea>
    </label>
    <button type="button" class="btn btn-small" [disabled]="busy() || !text().trim()" (click)="check()">
      {{ busy() ? 'Checking…' : 'Check with AI' }}
    </button>
    @if (error()) {
      <p class="form-error" role="alert">{{ error() }}</p>
    }
    @if (verdict(); as result) {
      <p class="feedback" role="status">
        <strong>AI: {{ labels[result.result] }}.</strong> {{ result.feedback }}
      </p>
    }
  `,
  styles: `
    :host {
      display: block;
      margin: 12px 0;
    }
    textarea {
      width: 100%;
    }
    .feedback {
      white-space: pre-wrap;
    }
  `,
})
export class AnswerCheckComponent {
  private readonly itemsService = inject(ItemsService);

  readonly itemId = input.required<number>();
  readonly initial = input('');
  readonly label = input('Your answer (optional)');
  readonly textChange = output<string>();

  protected readonly labels = LABELS;
  protected readonly text = linkedSignal({ source: this.itemId, computation: () => this.initial() });
  protected readonly verdict = linkedSignal<number, { result: keyof typeof LABELS; feedback: string } | null>({
    source: this.itemId,
    computation: () => null,
  });
  protected readonly busy = signal(false);
  protected readonly error = linkedSignal<number, string | null>({ source: this.itemId, computation: () => null });

  protected type(value: string): void {
    this.text.set(value);
    this.textChange.emit(value);
  }

  protected check(): void {
    const itemId = this.itemId();
    this.busy.set(true);
    this.error.set(null);
    this.itemsService.gradeAnswer(itemId, this.text()).subscribe({
      next: (result) => {
        this.busy.set(false);
        // A reply for an earlier question must not appear under this one.
        if (this.itemId() === itemId) {
          this.verdict.set(result);
        }
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.error.set(apiErrorMessage(error, 'The AI could not check the answer.'));
      },
    });
  }
}
