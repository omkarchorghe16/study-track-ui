import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { AiPrompt } from '../../core/models/admin.models';
import { AdminService } from '../../core/services/admin.service';
import { apiErrorMessage } from '../../core/services/api-error';
import { ToastService } from '../../core/services/toast.service';
import { DialogComponent } from '../../shared/components/dialog/dialog.component';
import { ErrorBannerComponent } from '../../shared/ui/error-banner.component';

const SHORTEST_PROMPT = 20;

/** The instructions to the AI kept in the database, each changed in a popup. */
@Component({
  selector: 'app-ai-prompts',
  imports: [DatePipe, DialogComponent, ErrorBannerComponent],
  templateUrl: './ai-prompts.component.html',
  styles: `
    .prompt {
      margin-bottom: var(--space-3);
      padding: var(--space-4);
    }
    .prompt h3,
    .prompt p {
      margin: 0 0 var(--space-2);
    }
    textarea {
      font-family: inherit;
      line-height: 1.5;
    }
    .end {
      justify-content: flex-end;
    }
  `,
})
export class AiPromptsComponent {
  private readonly adminService = inject(AdminService);
  private readonly toastService = inject(ToastService);

  protected readonly prompts = signal<AiPrompt[] | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly editing = signal<AiPrompt | null>(null);
  protected readonly text = signal('');
  protected readonly saving = signal(false);
  protected readonly saveError = signal<string | null>(null);
  protected readonly canSave = computed(
    () => !this.saving() && this.text().trim().length >= SHORTEST_PROMPT && this.text().trim() !== this.editing()?.content,
  );

  constructor() {
    this.load();
  }

  protected load(): void {
    this.error.set(null);
    this.adminService.listAiPrompts().subscribe({
      next: (prompts) => this.prompts.set(prompts),
      error: (error: unknown) => this.error.set(apiErrorMessage(error, 'Could not load the prompts.')),
    });
  }

  protected edit(prompt: AiPrompt): void {
    this.saveError.set(null);
    this.text.set(prompt.content);
    this.editing.set(prompt);
  }

  /** Escape and ✕ wait while the text is being saved. */
  protected close(): void {
    if (!this.saving()) {
      this.editing.set(null);
    }
  }

  protected save(): void {
    const prompt = this.editing();
    if (!prompt) {
      return;
    }
    this.saveError.set(null);
    this.saving.set(true);
    this.adminService.updateAiPrompt(prompt.key, this.text()).subscribe({
      next: (saved) => {
        this.prompts.update((prompts) => (prompts ?? []).map((each) => (each.key === saved.key ? saved : each)));
        this.saving.set(false);
        this.editing.set(null);
        this.toastService.showSuccess('Prompt saved.');
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.saveError.set(apiErrorMessage(error, 'Could not save the prompt.'));
      },
    });
  }
}
