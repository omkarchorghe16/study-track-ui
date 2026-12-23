import { Component, inject, input, linkedSignal } from '@angular/core';
import { apiErrorMessage } from '../../../core/services/api-error';
import { ItemsService } from '../../../core/services/items.service';
import { ToastService } from '../../../core/services/toast.service';

/** "Report a wrong answer" under a question; an admin reads the reports. */
@Component({
  selector: 'app-report-answer',
  template: `
    @if (!open()) {
      <button type="button" class="btn btn-small btn-ghost" (click)="open.set(true)">Report a wrong answer</button>
    } @else {
      <form (submit)="$event.preventDefault(); send(note.value)">
        <label class="field"><span>What is wrong?</span><textarea #note rows="2" maxlength="1000" required></textarea></label>
        <div class="actions-row">
          <button type="submit" class="btn btn-small">Send report</button>
          <button type="button" class="btn btn-small btn-ghost" (click)="open.set(false)">Cancel</button>
        </div>
      </form>
    }
  `,
  styles: `
    :host {
      display: block;
      margin-top: 10px;
    }
    textarea {
      width: 100%;
    }
  `,
})
export class ReportAnswerComponent {
  private readonly itemsService = inject(ItemsService);
  private readonly toastService = inject(ToastService);

  readonly itemId = input.required<number>();
  protected readonly open = linkedSignal({ source: this.itemId, computation: () => false });

  protected send(text: string): void {
    const note = text.trim();
    if (!note) {
      return;
    }
    this.itemsService.reportAnswer(this.itemId(), note).subscribe({
      next: () => {
        this.open.set(false);
        this.toastService.showSuccess('Thanks. The report is on the Admin page.');
      },
      error: (error: unknown) => this.toastService.showError(apiErrorMessage(error, 'Could not send the report.')),
    });
  }
}
