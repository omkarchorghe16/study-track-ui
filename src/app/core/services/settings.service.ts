import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { LlmConnectionTest, LlmProvider, LlmProviderUsage, LlmSettings, LlmSettingsRequest } from '../models/llm-settings.models';

const LLM_SETTINGS_URL = '/api/v1/settings/llm';

@Injectable({ providedIn: 'root' })
export class SettingsService {
  private readonly http = inject(HttpClient);

  getLlmSettings(): Observable<LlmSettings> {
    return this.http.get<LlmSettings>(LLM_SETTINGS_URL);
  }

  replaceLlmSettings(request: LlmSettingsRequest): Observable<LlmSettings> {
    return this.http.put<LlmSettings>(LLM_SETTINGS_URL, request);
  }

  /** Tests the given settings without saving them, or the saved ones when `request` is omitted. */
  testLlmConnection(request?: LlmSettingsRequest): Observable<LlmConnectionTest> {
    return this.http.post<LlmConnectionTest>(`${LLM_SETTINGS_URL}/test`, request ?? null);
  }

  /** Admin only: today's use of each AI provider and its daily limit where known. */
  listLlmUsage(): Observable<LlmProviderUsage[]> {
    return this.http.get<LlmProviderUsage[]>(`${LLM_SETTINGS_URL}/usage`);
  }

  /** Admin only: switches on exactly these providers for the whole app. */
  replaceProviderSwitches(enabled: LlmProvider[]): Observable<LlmSettings> {
    return this.http.put<LlmSettings>(`${LLM_SETTINGS_URL}/providers`, { enabled });
  }
}
