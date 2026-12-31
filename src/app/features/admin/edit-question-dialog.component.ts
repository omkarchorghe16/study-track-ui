import { Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { ContentQuestion } from '../../core/models/admin.models';
import { Difficulty } from '../../core/models/item.models';
import { AdminService } from '../../core/services/admin.service';
import { apiErrorMessage } from '../../core/services/api-error';
import { ToastService } from '../../core/services/toast.service';
import { DialogComponent } from '../../shared/components/dialog/dialog.component';

const MOST_OPTIONS = 6;
const FEWEST_OPTIONS = 2;

/** Corrects one catalog question: its texts and, for multiple choice, its options and which one is right. */
@Component({
  selector: 'app-edit-question-dialog',
  imports: [DialogComponent],
  templateUrl: './edit-question-dialog.component.html',
  styles: `
    fieldset {
      margin: 0 0 14px;
      padding: 10px 12px;
      border: 1px solid var(--border);
      border-radius: 6px;
    }
    .option {
      display: flex;
      align-items: center;
      gap: 8px;
      margin-bottom: 8px;
    }
    textarea {
      font-family: inherit;
    }
    .end {
      justify-content: flex-end;
    }
  `,
})
export class EditQuestionDialogComponent {
  private readonly adminService = inject(AdminService);
  private readonly toastService = inject(ToastService);

  /** The question to edit; null keeps the dialog closed. */
  readonly questionId = input<number | null>(null);
  readonly saved = output<void>();
  readonly closed = output<void>();

  protected readonly most = MOST_OPTIONS;
  protected readonly fewest = FEWEST_OPTIONS;
  protected readonly loaded = signal<ContentQuestion | null>(null);
  protected readonly text = signal('');
  protected readonly answer = signal('');
  protected readonly explanation = signal('');
  protected readonly difficulty = signal<Difficulty>('MEDIUM');
  protected readonly options = signal<string[]>([]);
  /** Position of the right option; null after the right one was removed. */
  protected readonly right = signal<number | null>(null);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly multipleChoice = computed(() => this.loaded()?.type === 'MULTIPLE_CHOICE');
  /** What still has to be put right before saving; empty when nothing. */
  protected readonly problem = computed(() => {
    if (!this.text().trim() || !this.answer().trim()) {
      return 'The question and the answer need a text.';
    }
    if (!this.multipleChoice()) {
      return '';
    }
    const options = this.options().map((each) => each.replace(/\s+/g, ' ').trim());
    if (options.some((each) => !each)) {
      return 'Fill in every option or remove it.';
    }
    if (new Set(options).size < options.length) {
      return 'Two options are the same.';
    }
    return this.right() === null ? 'Mark the right option.' : '';
  });

  constructor() {
    effect(() => {
      const id = this.questionId();
      untracked(() => this.load(id));
    });
  }

  protected letter(index: number): string {
    return String.fromCharCode(65 + index);
  }

  protected changeOption(index: number, value: string): void {
    this.options.update((options) => options.map((each, i) => (i === index ? value : each)));
  }

  protected addOption(): void {
    this.options.update((options) => [...options, '']);
  }

  protected removeOption(index: number): void {
    this.options.update((options) => options.filter((_, i) => i !== index));
    this.right.update((right) => {
      if (right === null || right === index) {
        return null;
      }
      return right > index ? right - 1 : right;
    });
  }

  protected save(): void {
    const question = this.loaded();
    if (!question || this.busy() || this.problem()) {
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    const change = {
      difficulty: this.difficulty(),
      question: this.text(),
      answer: this.answer(),
      explanation: this.explanation(),
      codeExample: question.codeExample,
      ...(this.multipleChoice() ? { options: this.options(), correctOption: this.right()! } : {}),
    };
    this.adminService.updateQuestion(question.id, change).subscribe({
      next: () => {
        this.busy.set(false);
        this.toastService.showSuccess('Question saved.');
        this.saved.emit();
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.error.set(apiErrorMessage(error, 'Could not save the question.'));
      },
    });
  }

  private load(id: number | null): void {
    this.loaded.set(null);
    this.error.set(null);
    if (id === null) {
      return;
    }
    this.adminService.getQuestion(id).subscribe({
      next: (question) => {
        // Another question may have been opened meanwhile.
        if (this.questionId() !== id) {
          return;
        }
        this.text.set(question.question);
        this.answer.set(question.answer ?? '');
        this.explanation.set(question.explanation ?? '');
        this.difficulty.set(question.difficulty);
        this.options.set(question.options);
        this.right.set(question.correctOption ?? null);
        this.loaded.set(question);
      },
      error: (error: unknown) => this.questionId() === id && this.error.set(apiErrorMessage(error, 'Could not load the question.')),
    });
  }
}
