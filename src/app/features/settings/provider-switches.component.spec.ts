import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { LlmProviderInfo } from '../../core/models/llm-settings.models';
import { ProviderSwitchesComponent } from './provider-switches.component';

const info = (provider: LlmProviderInfo['provider'], enabled: boolean): LlmProviderInfo => ({
  provider,
  enabled,
  defaultModel: 'm',
  defaultBaseUrl: 'http://localhost',
  apiKeyRequired: true,
  apiKeyConfigured: true,
});

describe('ProviderSwitchesComponent', () => {
  it('sends the providers that are on only after Approve', () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(ProviderSwitchesComponent);
    fixture.componentRef.setInput('providers', [info('ANTHROPIC', false), info('GEMINI', true), info('GROQ', true)]);
    fixture.detectChanges();
    const page = fixture.nativeElement as HTMLElement;
    http.expectOne('/api/v1/users/me').flush({ id: 1, displayName: 'Tester', admin: true });
    fixture.detectChanges();
    const today = { requests: 2, failedRequests: 0, tokens: 10 };
    http.expectOne('/api/v1/settings/llm/usage').flush([
      { provider: 'ANTHROPIC', model: 'a', ...today },
      { provider: 'GROQ', model: 'q', ...today, dailyLimit: 1000, remaining: 998 },
    ]);
    fixture.detectChanges();
    // Only for a provider that is on.
    expect(page.querySelectorAll('app-provider-usage')).toHaveLength(1);
    expect(page.querySelector('app-provider-usage')?.textContent).toContain('2 of 1,000');
    const approve = page.querySelector('button')!;
    expect(approve.disabled).toBe(true);

    page.querySelectorAll<HTMLInputElement>('input')[2].click();
    fixture.detectChanges();
    http.expectNone('/api/v1/settings/llm/providers');
    approve.click();

    const request = http.expectOne('/api/v1/settings/llm/providers');
    expect(request.request.body).toEqual({ enabled: ['GEMINI'] });
    http.verify();
  });
});
