import { TestBed } from '@angular/core/testing';
import { LlmProviderUsage } from '../../core/models/llm-settings.models';
import { ProviderUsageComponent } from './provider-usage.component';

const AT = '2026-12-26T18:00:00Z';

function show(usage: Partial<LlmProviderUsage>): HTMLElement {
  const fixture = TestBed.createComponent(ProviderUsageComponent);
  fixture.componentRef.setInput('label', 'AI');
  fixture.componentRef.setInput('usage', { provider: 'GROQ', requests: 5, failedRequests: 0, tokens: 1200, ...usage });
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

  it('counts itself against a limit learnt earlier, and says when a provider is paused', () => {
    const page = show({ provider: 'GEMINI', dailyLimit: 20, pausedUntil: AT });
    expect(words(page)).toContain('5 of 20 requests used today, 15 left');
    expect(words(page)).toContain('Paused until');
  });
});
