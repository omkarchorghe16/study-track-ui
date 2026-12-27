import { TestBed } from '@angular/core/testing';
import { LlmProviderUsage } from '../../core/models/llm-settings.models';
import { ProviderUsageComponent } from './provider-usage.component';

const AT = '2026-12-26T18:00:00Z';

function show(...usages: Partial<LlmProviderUsage>[]): HTMLElement {
  const fixture = TestBed.createComponent(ProviderUsageComponent);
  fixture.componentRef.setInput(
    'usage',
    usages.map((usage) => ({ provider: 'GROQ', model: 'm', requests: 5, failedRequests: 0, tokens: 1200, ...usage })),
  );
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}
const words = (element: HTMLElement) => element.textContent!.replace(/\s+/g, ' ');

describe('ProviderUsageComponent', () => {
  it('shows what the provider says is used and left, with the app’s own count', () => {
    const page = show({ dailyLimit: 1000, remaining: 977, toldAt: AT, failedRequests: 1 });
    expect(words(page)).toContain('23 of 1,000 requests used today, 977 left');
    expect(words(page)).toContain('This app: 5 requests (1 failed) and 1,200 tokens');
    expect(page.querySelector('progress')?.value).toBe(23);
  });

  it('says where Gemini’s limit can be seen while Google has not told it', () => {
    const page = show({ provider: 'GEMINI' });
    expect(page.querySelector('progress')).toBeNull();
    expect(words(page)).toContain('only once it is reached');
    expect(page.querySelector('a')?.href).toBe('https://aistudio.google.com/rate-limit');
  });

  it('counts itself against a limit learnt earlier', () => {
    const page = show({ provider: 'GEMINI', dailyLimit: 20 });
    expect(words(page)).toContain('5 of 20 requests used today, 15 left');
    expect(page.querySelector('.badge')).toBeNull();
  });

  it('shows every model with its own limit, and the note about Google once', () => {
    const page = show(
      { provider: 'GEMINI', model: 'flash', dailyLimit: 20, remaining: 0, lastFailure: 'DAY_LIMIT', lastFailedAt: AT },
      { provider: 'GEMINI', model: 'flash-lite', requests: 3 },
    );
    expect(words(page)).toContain('flash-lite');
    expect(page.querySelectorAll('.badge').length).toBe(1);
    expect(page.querySelector('progress')?.getAttribute('aria-label')).toBe('flash daily limit used');
    expect(page.querySelectorAll('a').length).toBe(1);
  });

  it('marks a reached daily limit, and does not take a busy provider for one', () => {
    const limit = show({ provider: 'GEMINI', dailyLimit: 20, remaining: 0, lastFailure: 'DAY_LIMIT', lastFailedAt: AT, pausedUntil: AT });
    expect(limit.querySelector('.badge.down')?.textContent).toBe('Daily limit reached');
    expect(words(limit)).toContain('Not asked again until');

    const busy = show({ provider: 'GEMINI', lastFailure: 'BUSY', lastFailedAt: AT });
    expect(busy.querySelector('.badge.neutral')?.textContent).toBe('Busy');
    expect(words(busy)).toContain('not the daily limit');
  });
});
