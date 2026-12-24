import { Component, computed, effect, inject, input, linkedSignal, output, signal, untracked } from '@angular/core';
import { BankQuestion, PreviewRow } from '../../core/models/catalog-draft.models';
import { apiErrorMessage } from '../../core/services/api-error';
import { CatalogDraftsService } from '../../core/services/catalog-drafts.service';
import { ToastService } from '../../core/services/toast.service';
import { ErrorBannerComponent } from '../../shared/ui/error-banner.component';

const STATUS_LABELS: Record<PreviewRow['status'], string> = { NEW: 'New', DUPLICATE: 'Duplicate', INVALID: 'Needs a fix' };

/** The questions about to be imported: what is new, repeated or broken. Rows can be corrected or left out. */
@Component({
  selector: 'app-question-preview',
  imports: [ErrorBannerComponent],
  template: `
    <section class="card preview" aria-labelledby="preview-heading">
      <h2 id="preview-heading">Preview</h2>
      <p role="status">{{ summary() }}</p>
      @if (error()) {
        <app-error-banner [message]="error()" />
      }
      <datalist id="preview-subtopics">
        @for (path of paths(); track path) {
          <option [value]="path"></option>
        }
      </datalist>
      <ol>
        @for (entry of entries(); track $index; let i = $index) {
          <li>
            <label class="pick"
              ><input #pick type="checkbox" [checked]="isPicked(i)" [disabled]="status(i) !== 'NEW'" (change)="exclude(i, !pick.checked)" />
              <strong [class.problem]="status(i) === 'INVALID'">{{ label(i) }}</strong>
              <span class="text-muted">{{ checks()[i]?.reason }}</span></label
            >
            <label class="field"
              ><span>Question</span
              ><textarea #q rows="2" [value]="entry.question ?? ''" (change)="edit(i, { question: q.value })"></textarea>
            </label>
            <label class="field"
              ><span>Answer</span><textarea #a rows="2" [value]="entry.answer ?? ''" (change)="edit(i, { answer: a.value })"></textarea>
            </label>
            @if (entry.options?.length) {
              <p class="text-muted">Options: {{ entry.options!.join(' · ') }}</p>
            }
            <div class="meta">
              <label class="field"
                ><span>Subtopic</span
                ><input #s list="preview-subtopics" [value]="entry.subtopic ?? ''" (change)="edit(i, { subtopic: s.value })"
              /></label>
              <label class="field"
                ><span>Difficulty</span>
                <select #d (change)="edit(i, { difficulty: d.value })">
                  @for (value of difficulties; track value) {
                    <option [value]="value" [selected]="entry.difficulty?.toUpperCase() === value">{{ value }}</option>
                  }
                </select>
              </label>
              <span class="text-muted">{{ entry.type }}</span>
            </div>
          </li>
        }
      </ol>
      <button type="button" class="btn btn-primary" [disabled]="busy() || !picked().length" (click)="send()">
        {{ busy() ? 'Working…' : 'Import ' + picked().length + (picked().length === 1 ? ' question' : ' questions') }}
      </button>
      @for (reason of rejected().slice(0, 20); track $index) {
        <p class="problem">{{ reason }}</p>
      }
    </section>
  `,
  styles: `
    .preview {
      padding: 18px 20px;
      margin-top: 16px;
    }
    li {
      margin-bottom: 18px;
    }
    .pick,
    .meta {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      align-items: center;
    }
    .meta .field {
      flex: 1 1 200px;
    }
    textarea,
    .meta input,
    select {
      width: 100%;
    }
    .problem {
      color: var(--negative-text);
    }
  `,
})
export class QuestionPreviewComponent {
  private readonly draftsService = inject(CatalogDraftsService);
  private readonly toastService = inject(ToastService);

  readonly questions = input.required<BankQuestion[]>();
  readonly paths = input<string[]>([]);
  readonly imported = output<void>();

  protected readonly difficulties = ['EASY', 'MEDIUM', 'HARD'];
  protected readonly entries = linkedSignal(() => this.questions());
  private readonly excluded = linkedSignal({ source: this.questions, computation: () => new Set<number>() });
  protected readonly checks = signal<PreviewRow[]>([]);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly rejected = signal<string[]>([]);

  protected readonly picked = computed(() => this.entries().filter((_, index) => this.isPicked(index)));
  protected readonly summary = computed(() => {
    const count = (status: PreviewRow['status']) => this.checks().filter((each) => each.status === status).length;
    return this.checks().length ? `${count('NEW')} new, ${count('DUPLICATE')} duplicates, ${count('INVALID')} need a fix.` : 'Checking…';
  });

  constructor() {
    effect(() => {
      this.entries();
      untracked(() => this.check());
    });
  }

  protected status(index: number): PreviewRow['status'] | undefined {
    return this.checks()[index]?.status;
  }

  protected label(index: number): string {
    const status = this.status(index);
    return status ? STATUS_LABELS[status] : 'Checking…';
  }

  protected isPicked(index: number): boolean {
    return this.status(index) === 'NEW' && !this.excluded().has(index);
  }

  protected exclude(index: number, out: boolean): void {
    this.excluded.update((excluded) => {
      const next = new Set(excluded);
      if (out) {
        next.add(index);
      } else {
        next.delete(index);
      }
      return next;
    });
  }

  protected edit(index: number, part: Partial<BankQuestion>): void {
    this.entries.update((entries) => entries.map((each, i) => (i === index ? { ...each, ...part } : each)));
  }

  protected send(): void {
    this.busy.set(true);
    this.error.set(null);
    this.draftsService.importQuestions(this.picked()).subscribe({
      next: (result) => {
        this.busy.set(false);
        this.rejected.set(result.rejected);
        this.toastService.showSuccess(`Added ${result.added} of ${result.received}; ${result.duplicates} were already there.`);
        this.imported.emit();
        this.check();
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.error.set(apiErrorMessage(error, 'Could not import.'));
      },
    });
  }

  private check(): void {
    const entries = this.entries();
    this.checks.set([]);
    this.draftsService.previewQuestions(entries).subscribe({
      // A later edit has its own answer on the way.
      next: (checks) => this.entries() === entries && this.checks.set(checks),
      error: (error: unknown) => this.error.set(apiErrorMessage(error, 'Could not check the questions.')),
    });
  }
}
