import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  LLM_API_KEY_VARIABLES,
  LLM_PROVIDER_LABELS,
  LlmConnectionTest,
  LlmProvider,
  LlmProviderInfo,
  LlmSettings,
  LlmSettingsRequest,
} from '../../core/models/llm-settings.models';
import { apiErrorMessage } from '../../core/services/api-error';
import { SettingsService } from '../../core/services/settings.service';
import { PALETTES, THEME_MODES, ThemeService } from '../../core/services/theme.service';
import { ToastService } from '../../core/services/toast.service';
import { ShellComponent } from '../../shared/components/shell/shell.component';
import { ErrorBannerComponent } from '../../shared/ui/error-banner.component';
import { ProviderSwitchesComponent } from './provider-switches.component';

/**
 * AI settings (`/settings`): the fallback order, provider, model, base URL and on/off, with a connection test, and which providers may be called.
 * API keys are never entered here; the page only shows whether the server has one.
 */
@Component({
  selector: 'app-settings',
  standalone: true,
  imports: [ErrorBannerComponent, ProviderSwitchesComponent, ShellComponent, FormsModule],
  template: `
    <app-shell>
      <section class="page-shell">
        <header class="page-header">
          <div>
            <h1>Settings</h1>
            <p>See which AI the app uses, and choose how the app looks.</p>
          </div>
        </header>

        @if (loadError()) {
          <app-error-banner [message]="loadError()" [retryable]="true" (retry)="loadSettings()" />
        } @else if (loading()) {
          <p class="skeleton" role="status">Loading settings…</p>
        } @else {
          <div class="ai-cards">
            <form class="card settings-card" (ngSubmit)="save()">
              <h2>AI provider</h2>
              @if (enabledProviders().length === 0) {
                <p class="form-error" role="alert">Every provider is off, so AI features do not work. Switch one on.</p>
              }
              @if (order().length > 0) {
                <p class="text-muted">
                  Every AI feature tries {{ orderText() }}, moving on when one fails. The choice below only sets the model and address used
                  for that provider.
                </p>
              }
              @if (saveError()) {
                <p class="form-error" role="alert">{{ saveError() }}</p>
              }
              <div class="field-row">
                <label class="field"
                  ><span>Provider</span>
                  <select name="provider" [ngModel]="provider()" (ngModelChange)="changeProvider($event)">
                    @for (option of enabledProviders(); track option.provider) {
                      <option [ngValue]="option.provider">{{ providerLabels[option.provider] }}</option>
                    }
                  </select>
                </label>
                <label class="field"
                  ><span>Model</span>
                  <input
                    name="model"
                    [(ngModel)]="model"
                    required
                    maxlength="100"
                    autocomplete="off"
                    [placeholder]="providerInfo()?.defaultModel ?? ''"
                  />
                </label>
              </div>
              <label class="field"
                ><span>Base URL</span>
                <input
                  name="baseUrl"
                  type="url"
                  [(ngModel)]="baseUrl"
                  maxlength="500"
                  autocomplete="off"
                  [placeholder]="providerInfo()?.defaultBaseUrl ?? ''"
                />
                <span class="field-hint">Leave blank for {{ providerInfo()?.defaultBaseUrl ?? 'the default' }}.</span>
              </label>
              <p class="key-status" [class.missing]="keyMissing()">
                @if (!providerInfo()?.apiKeyRequired) {
                  No API key needed. The model must be pulled on the Ollama server.
                } @else if (providerInfo()?.apiKeyConfigured) {
                  API key is set on the server.
                } @else {
                  No API key on the server. Set {{ apiKeyVariables[provider()] }} in the API's environment or .env, then restart it.
                }
              </p>
              <label class="check"><input type="checkbox" name="enabled" [(ngModel)]="enabled" /> AI enabled</label>

              @if (testResult(); as result) {
                <p [class]="result.ok ? 'test-ok' : 'form-error'" role="status">{{ result.ok ? '✓' : '✕' }} {{ result.message }}</p>
              }
              <div class="actions-row">
                <button type="submit" class="btn btn-primary" [disabled]="saving() || !model.trim() || enabledProviders().length === 0">
                  {{ saving() ? 'Saving…' : 'Save' }}
                </button>
                <button
                  type="button"
                  class="btn"
                  [disabled]="testing() || !model.trim() || enabledProviders().length === 0"
                  (click)="testConnection()"
                >
                  {{ testing() ? 'Testing…' : 'Test connection' }}
                </button>
              </div>
            </form>
            <app-provider-switches [providers]="providers()" (approved)="applySettings($event)" />
          </div>
        }
        <section class="card settings-card appearance" aria-labelledby="appearance-heading">
          <h2 id="appearance-heading">Appearance</h2>
          <fieldset class="theme-options">
            <legend class="sr-only">Light or dark</legend>
            @for (option of themeModes; track option.value) {
              <label class="check"
                ><input
                  type="radio"
                  name="theme"
                  [value]="option.value"
                  [checked]="themeService.mode() === option.value"
                  (change)="themeService.changeMode(option.value)"
                />
                {{ option.label }}</label
              >
            }
          </fieldset>
          <fieldset class="palettes">
            <legend class="field-label">Theme</legend>
            @for (option of palettes; track option.value) {
              <label class="palette" [class.on]="themeService.palette() === option.value">
                <input
                  type="radio"
                  name="palette"
                  [value]="option.value"
                  [checked]="themeService.palette() === option.value"
                  (change)="themeService.changePalette(option.value)"
                />
                <span class="swatch" [attr.data-swatch]="option.value" aria-hidden="true"><i></i><i></i><i></i></span>
                <span
                  ><strong>{{ option.label }}</strong
                  ><small>{{ option.hint }}</small></span
                >
              </label>
            }
          </fieldset>
          <div class="field-row">
            <label class="field"
              ><span>Text size</span>
              <select (change)="themeService.changeTextSize($any($event.target).value)">
                @for (size of ['normal', 'large', 'larger']; track size) {
                  <option [value]="size" [selected]="themeService.textSize() === size">
                    {{ size === 'normal' ? 'Normal' : size === 'large' ? 'Large' : 'Larger' }}
                  </option>
                }
              </select>
            </label>
            <label class="field"
              ><span>Reading width</span>
              <select (change)="themeService.changeReadingWidth($any($event.target).value)">
                <option value="normal" [selected]="themeService.readingWidth() === 'normal'">Comfortable</option>
                <option value="wide" [selected]="themeService.readingWidth() === 'wide'">Wide</option>
              </select>
            </label>
          </div>
          <p class="text-muted note">Saved in this browser.</p>
        </section>
      </section>
    </app-shell>
  `,
  styles: [
    `
      .ai-cards {
        display: flex;
        flex-wrap: wrap;
        align-items: flex-start;
        gap: 18px;
      }
      .ai-cards > form {
        flex: 1 1 420px;
      }
      .ai-cards > app-provider-switches {
        flex: 1 1 260px;
        max-width: 360px;
      }
      .settings-card {
        max-width: 640px;
        padding: 18px;
      }
      h2 {
        margin: 0 0 14px;
      }
      .key-status {
        margin: 0 0 14px;
        font-size: var(--text-sm);
        color: var(--positive-text);
      }
      .key-status.missing {
        color: var(--warning-text);
      }
      .check {
        display: flex;
        align-items: center;
        gap: 8px;
        margin-bottom: 14px;
        font-size: var(--text-sm);
      }
      .test-ok {
        color: var(--positive-text);
        font-size: var(--text-sm);
      }
      .note {
        margin: 0;
        font-size: var(--text-sm);
      }
      .appearance {
        margin-top: 18px;
      }
      .palettes {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
        gap: 10px;
        margin: 0 0 12px;
        padding: 0;
        border: 0;
      }
      .palette {
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 10px;
        border: 1px solid var(--border);
        border-radius: 10px;
        cursor: pointer;
      }
      .palette.on {
        border-color: var(--primary);
      }
      .palette small {
        display: block;
        color: var(--muted);
        font-size: var(--text-xs);
      }
      .palette strong {
        font-size: var(--text-md);
      }
      .swatch {
        display: flex;
        gap: 3px;
        padding: 6px;
        border-radius: 6px;
        background: var(--bg);
        border: 1px solid var(--border);
      }
      .swatch i {
        width: 10px;
        height: 22px;
        border-radius: 3px;
        background: var(--panel-raised);
      }
      .swatch i:nth-child(2) {
        background: var(--primary);
      }
      .swatch i:nth-child(3) {
        background: var(--accent);
      }
      .theme-options {
        display: flex;
        flex-wrap: wrap;
        gap: 6px 20px;
        margin: 0 0 10px;
        padding: 0;
        border: 0;
      }
    `,
  ],
})
export class SettingsComponent {
  private readonly settingsService = inject(SettingsService);
  private readonly toastService = inject(ToastService);
  protected readonly themeService = inject(ThemeService);
  protected readonly themeModes = THEME_MODES;
  protected readonly palettes = PALETTES;

  protected readonly providerLabels = LLM_PROVIDER_LABELS;
  protected readonly apiKeyVariables = LLM_API_KEY_VARIABLES;
  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);
  protected readonly providers = signal<LlmProviderInfo[]>([]);
  protected readonly order = signal<LlmProvider[]>([]);
  protected readonly orderText = computed(() =>
    this.order()
      .map((provider) => LLM_PROVIDER_LABELS[provider])
      .join(', then '),
  );
  protected readonly enabledProviders = computed(() => this.providers().filter((option) => option.enabled));
  protected readonly provider = signal<LlmProvider>('GEMINI');
  protected readonly providerInfo = computed(() => this.providers().find((option) => option.provider === this.provider()) ?? null);
  protected readonly keyMissing = computed(() => {
    const info = this.providerInfo();
    return info !== null && info.apiKeyRequired && !info.apiKeyConfigured;
  });
  protected model = '';
  protected baseUrl = '';
  protected enabled = true;

  protected readonly saving = signal(false);
  protected readonly saveError = signal<string | null>(null);
  protected readonly testing = signal(false);
  protected readonly testResult = signal<LlmConnectionTest | null>(null);

  constructor() {
    this.loadSettings();
  }

  protected loadSettings(): void {
    this.loading.set(true);
    this.loadError.set(null);
    this.settingsService.getLlmSettings().subscribe({
      next: (settings) => {
        this.applySettings(settings);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.loadError.set(apiErrorMessage(error, 'Could not load the settings.'));
      },
    });
  }

  /** Shows what the server has; also used after providers are switched. */
  protected applySettings(settings: LlmSettings): void {
    this.providers.set(settings.providers);
    this.order.set(settings.fallbackOrder ?? []);
    this.provider.set(settings.provider);
    this.model = settings.model;
    this.baseUrl = settings.baseUrl;
    this.enabled = settings.enabled;
    this.testResult.set(null);
  }

  /** A new provider starts from its own default model and base URL. */
  protected changeProvider(provider: LlmProvider): void {
    this.provider.set(provider);
    const info = this.providerInfo();
    this.model = info?.defaultModel ?? '';
    this.baseUrl = info?.defaultBaseUrl ?? '';
    this.testResult.set(null);
  }

  protected save(): void {
    if (this.saving() || !this.model.trim()) {
      return;
    }
    this.saving.set(true);
    this.saveError.set(null);
    this.settingsService.replaceLlmSettings(this.buildRequest()).subscribe({
      next: (settings) => {
        this.saving.set(false);
        this.model = settings.model;
        this.baseUrl = settings.baseUrl;
        this.toastService.showSuccess('LLM settings saved.');
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.saveError.set(apiErrorMessage(error, 'Could not save the settings.'));
      },
    });
  }

  /** Tests what is on the form, saved or not. */
  protected testConnection(): void {
    this.testing.set(true);
    this.testResult.set(null);
    this.settingsService.testLlmConnection(this.buildRequest()).subscribe({
      next: (result) => {
        this.testing.set(false);
        this.testResult.set(result);
      },
      error: (error: unknown) => {
        this.testing.set(false);
        this.testResult.set({
          ok: false,
          message: apiErrorMessage(error, 'Could not test the connection.'),
          provider: this.provider(),
          model: this.model,
        });
      },
    });
  }

  private buildRequest(): LlmSettingsRequest {
    return { provider: this.provider(), model: this.model.trim(), baseUrl: this.baseUrl.trim() || null, enabled: this.enabled };
  }
}
