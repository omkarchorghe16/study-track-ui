import { Component, computed, effect, inject, input, linkedSignal, output, signal, untracked } from '@angular/core';
import { LLM_PROVIDER_LABELS, LlmProvider, LlmProviderInfo, LlmProviderUsage, LlmSettings } from '../../core/models/llm-settings.models';
import { AdminAccessService } from '../../core/services/admin-access.service';
import { apiErrorMessage } from '../../core/services/api-error';
import { SettingsService } from '../../core/services/settings.service';
import { ToastService } from '../../core/services/toast.service';
import { ProviderUsageComponent } from './provider-usage.component';

/** Switches AI providers on or off for the whole app; nothing changes until Approve is pressed. An admin also sees today's use of each. */
@Component({
  selector: 'app-provider-switches',
  standalone: true,
  imports: [ProviderUsageComponent],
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
            @if (usage().get(option.provider); as today) {
              @if (today.length && option.enabled && (!option.apiKeyRequired || option.apiKeyConfigured)) {
                <app-provider-usage [usage]="today" />
              }
            }
          </li>
        }
      </ul>
      @if (usageError()) {
        <p class="form-error" role="alert">{{ usageError() }}</p>
      }
      <div class="actions-row">
        <button type="button" class="btn btn-primary" [disabled]="!changed() || saving()" (click)="approve()">
          {{ saving() ? 'Saving…' : 'Approve' }}
        </button>
        @if (access.isAdmin()) {
          <button type="button" class="btn" [disabled]="loadingUsage()" (click)="loadUsage()">
            {{ loadingUsage() ? 'Refreshing…' : 'Refresh usage' }}
          </button>
        }
      </div>
    </section>
  `,
  styles: `
    .card {
      padding: 18px;
    }
    h2 {
      margin: 0 0 8px;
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
      font-size: var(--text-sm);
    }
    .note {
      margin-left: auto;
      color: var(--muted);
      font-size: var(--text-xs);
    }
  `,
})
export class ProviderSwitchesComponent {
  private readonly settingsService = inject(SettingsService);
  private readonly toastService = inject(ToastService);
  protected readonly access = inject(AdminAccessService);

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

  protected readonly usage = signal<ReadonlyMap<LlmProvider, LlmProviderUsage[]>>(new Map());
  protected readonly loadingUsage = signal(false);
  protected readonly usageError = signal<string | null>(null);

  constructor() {
    effect(() => {
      if (this.access.isAdmin()) {
        untracked(() => this.loadUsage());
      }
    });
  }

  protected loadUsage(): void {
    this.loadingUsage.set(true);
    this.usageError.set(null);
    this.settingsService.listLlmUsage().subscribe({
      next: (usage) => {
        this.loadingUsage.set(false);
        this.usage.set(new Map(this.providers().map(({ provider }) => [provider, usage.filter((each) => each.provider === provider)])));
      },
      error: (error: unknown) => {
        this.loadingUsage.set(false);
        this.usageError.set(apiErrorMessage(error, 'Could not load the usage.'));
      },
    });
  }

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
