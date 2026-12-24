import { Component, computed, inject, input, linkedSignal, output, signal } from '@angular/core';
import { LLM_PROVIDER_LABELS, LlmProvider, LlmProviderInfo, LlmSettings } from '../../core/models/llm-settings.models';
import { apiErrorMessage } from '../../core/services/api-error';
import { SettingsService } from '../../core/services/settings.service';
import { ToastService } from '../../core/services/toast.service';

/** Switches AI providers on or off for the whole app; nothing changes until Approve is pressed. */
@Component({
  selector: 'app-provider-switches',
  standalone: true,
  template: `
    <section class="card" aria-labelledby="providers-heading">
      <h2 id="providers-heading">AI providers</h2>
      <p class="text-muted">A provider that is off is never called, not even as a fallback.</p>
      @if (error()) {
        <p class="form-error" role="alert">{{ error() }}</p>
      }
      <ul>
        @for (option of providers(); track option.provider) {
          <li>
            <label>
              <input
                type="checkbox"
                role="switch"
                [checked]="selected().has(option.provider)"
                [disabled]="saving()"
                (change)="toggle(option.provider)"
              />
              <span>{{ labels[option.provider] }}</span>
              <span class="note">{{ describe(option) }}</span>
            </label>
          </li>
        }
      </ul>
      <button type="button" class="btn btn-primary" [disabled]="!changed() || saving()" (click)="approve()">
        {{ saving() ? 'Saving…' : 'Approve' }}
      </button>
    </section>
  `,
  styles: `
    .card {
      padding: 18px;
    }
    h2 {
      margin: 0 0 8px;
      font-size: 1rem;
    }
    ul {
      list-style: none;
      margin: 0 0 14px;
      padding: 0;
    }
    label {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 5px 0;
      cursor: pointer;
      font-size: 0.84rem;
    }
    .note {
      margin-left: auto;
      color: var(--muted);
      font-size: 0.72rem;
    }
  `,
})
export class ProviderSwitchesComponent {
  private readonly settingsService = inject(SettingsService);
  private readonly toastService = inject(ToastService);

  readonly providers = input.required<LlmProviderInfo[]>();
  /** The settings after an approval. */
  readonly approved = output<LlmSettings>();

  protected readonly labels = LLM_PROVIDER_LABELS;
  private readonly saved = computed(
    () =>
      new Set(
        this.providers()
          .filter((option) => option.enabled)
          .map((option) => option.provider),
      ),
  );
  protected readonly selected = linkedSignal(() => new Set(this.saved()));
  protected readonly changed = computed(() => this.providers().some((option) => this.selected().has(option.provider) !== option.enabled));
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  protected describe(option: LlmProviderInfo): string {
    const key = !option.apiKeyRequired || option.apiKeyConfigured ? '' : 'no API key';
    const cost = option.provider === 'ANTHROPIC' || option.provider === 'OPENAI' ? 'paid' : '';
    return [cost, key].filter(Boolean).join(', ');
  }

  protected toggle(provider: LlmProvider): void {
    this.selected.update((current) => {
      const next = new Set(current);
      if (!next.delete(provider)) {
        next.add(provider);
      }
      return next;
    });
  }

  protected approve(): void {
    this.saving.set(true);
    this.error.set(null);
    this.settingsService.replaceProviderSwitches([...this.selected()]).subscribe({
      next: (settings) => {
        this.saving.set(false);
        this.toastService.showSuccess('AI providers updated.');
        this.approved.emit(settings);
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.error.set(apiErrorMessage(error, 'Could not update the providers.'));
      },
    });
  }
}
