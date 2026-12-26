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
  templateUrl: './settings.component.html',
  styleUrl: './settings.component.scss',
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
  protected readonly model = signal('');
  protected readonly baseUrl = signal('');
  protected readonly enabled = signal(true);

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
    this.model.set(settings.model);
    this.baseUrl.set(settings.baseUrl);
    this.enabled.set(settings.enabled);
    this.testResult.set(null);
  }

  /** A new provider starts from its own default model and base URL. */
  protected changeProvider(provider: LlmProvider): void {
    this.provider.set(provider);
    const info = this.providerInfo();
    this.model.set(info?.defaultModel ?? '');
    this.baseUrl.set(info?.defaultBaseUrl ?? '');
    this.testResult.set(null);
  }

  protected save(): void {
    if (this.saving() || !this.model().trim()) {
      return;
    }
    this.saving.set(true);
    this.saveError.set(null);
    this.settingsService.replaceLlmSettings(this.buildRequest()).subscribe({
      next: (settings) => {
        this.saving.set(false);
        this.model.set(settings.model);
        this.baseUrl.set(settings.baseUrl);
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
          model: this.model(),
        });
      },
    });
  }

  private buildRequest(): LlmSettingsRequest {
    return { provider: this.provider(), model: this.model().trim(), baseUrl: this.baseUrl().trim() || null, enabled: this.enabled() };
  }
}
