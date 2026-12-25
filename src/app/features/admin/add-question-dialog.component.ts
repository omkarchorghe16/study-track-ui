import { Component, effect, inject, input, output, signal, untracked } from '@angular/core';
import { SubtopicRow } from '../../core/models/admin.models';
import { apiErrorMessage } from '../../core/services/api-error';
import { CatalogDraftsService } from '../../core/services/catalog-drafts.service';
import { ToastService } from '../../core/services/toast.service';
import { DialogComponent } from '../../shared/components/dialog/dialog.component';

/** One question the admin writes for a catalog subtopic. It is published at once, without AI. */
@Component({
  selector: 'app-add-question-dialog',
  imports: [DialogComponent],
  template: `
    <app-dialog [open]="!!subtopic()" heading="Add question" [wide]="true" (closed)="closed.emit()">
      @if (subtopic(); as target) {
        <p class="text-muted">{{ target.role }} › {{ target.topic }} › {{ target.path }}</p>
        <label class="field"
          ><span>Question</span><textarea #question rows="3" maxlength="4000" (input)="text.set(question.value)"></textarea>
        </label>
        <label class="field"
          ><span>Answer</span><textarea #answer rows="8" maxlength="20000" (input)="reply.set(answer.value)" [value]="reply()"></textarea>
        </label>
        <label class="field"
          ><span>Difficulty</span>
          <select #level (change)="difficulty.set(level.value)">
            <option value="EASY">Easy</option>
            <option value="MEDIUM" selected>Medium</option>
            <option value="HARD">Hard</option>
          </select>
        </label>
        @if (error()) {
          <p class="form-error" role="alert">{{ error() }}</p>
        }
        <div class="actions-row end">
          <button type="button" class="btn" (click)="closed.emit()">Cancel</button>
          <button type="button" class="btn btn-primary" [disabled]="busy() || !text().trim() || !reply().trim()" (click)="save(target)">
            {{ busy() ? 'Adding…' : 'Add question' }}
          </button>
        </div>
      }
    </app-dialog>
  `,
  styles: `
    textarea {
      font-family: inherit;
    }
    .end {
      justify-content: flex-end;
    }
  `,
})
export class AddQuestionDialogComponent {
  private readonly draftsService = inject(CatalogDraftsService);
  private readonly toastService = inject(ToastService);

  /** The subtopic to add to; null keeps the dialog closed. */
  readonly subtopic = input<SubtopicRow | null>(null);
  readonly added = output<SubtopicRow>();
  readonly closed = output<void>();

  protected readonly text = signal('');
  protected readonly reply = signal('');
  protected readonly difficulty = signal('MEDIUM');
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  constructor() {
    effect(() => {
      if (this.subtopic()) {
        untracked(() => {
          this.text.set('');
          this.reply.set('');
          this.difficulty.set('MEDIUM');
          this.error.set(null);
        });
      }
    });
  }

  protected save(target: SubtopicRow): void {
    this.busy.set(true);
    this.error.set(null);
    const question = {
      track: target.role,
      topic: target.topic,
      subtopic: target.path,
      type: 'THEORY',
      difficulty: this.difficulty(),
      question: this.text(),
      answer: this.reply(),
    };
    this.draftsService.importQuestions([question]).subscribe({
      next: (result) => {
        this.busy.set(false);
        if (result.added) {
          this.toastService.showSuccess('Question added.');
          this.added.emit(target);
        } else {
          this.error.set(result.duplicates ? 'This topic already has that question.' : (result.rejected[0] ?? 'Not added.'));
        }
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.error.set(apiErrorMessage(error, 'Could not add the question.'));
      },
    });
  }
}
