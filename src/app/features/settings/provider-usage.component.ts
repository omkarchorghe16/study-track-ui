import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, input } from '@angular/core';
import { LlmProviderProblem, LlmProviderUsage } from '../../core/models/llm-settings.models';

const PROBLEMS: Record<LlmProviderProblem, { title: string; meaning: string }> = {
  DAY_LIMIT: { title: 'Daily limit reached', meaning: 'The provider answers no more requests today.' },
  BUSY: { title: 'Busy', meaning: 'Overloaded or not reachable, not the daily limit.' },
  SETTINGS: { title: 'Key or model rejected', meaning: 'Check the API key, model and address.' },
};

/** What one AI provider was asked today, and how much of its daily limit is used where the provider tells it. */
@Component({
  selector: 'app-provider-usage',
  imports: [DatePipe, DecimalPipe],
  template: `
    @let today = usage();
    @if (today.lastFailure; as problem) {
      <p>
        <span class="badge" [class.down]="problem !== 'BUSY'" [class.neutral]="problem === 'BUSY'">{{ problems[problem].title }}</span>
        {{ problems[problem].meaning }} Last failed at {{ today.lastFailedAt | date: 'shortTime' }}.
        @if (today.pausedUntil) {
          Not asked again until {{ today.pausedUntil | date: 'MMM d, h:mm a' }}.
        }
      </p>
    }
    @if (used() !== null) {
      <progress [value]="used()" [max]="today.dailyLimit" [attr.aria-label]="label() + ' daily limit used'"></progress>
      <p>
        <b>{{ used() | number }} of {{ today.dailyLimit | number }}</b> requests used today, {{ left() | number }} left
        @if (today.remaining !== undefined && today.toldAt) {
          (told by the provider at {{ today.toldAt | date: 'shortTime' }})
        }
      </p>
    }
    <p>
      This app: {{ today.requests | number }} {{ today.requests === 1 ? 'request' : 'requests' }}
      @if (today.failedRequests) {
        ({{ today.failedRequests | number }} failed)
      }
      and {{ today.tokens | number }} tokens today
    </p>
    @if (today.dailyLimit === undefined && today.provider === 'GROQ') {
      <p>The daily limit shows after the next Groq request.</p>
    }
    @if (today.provider === 'GEMINI') {
      <p>
        @if (today.dailyLimit === undefined) {
          Google tells its daily limit only once it is reached.
        } @else if (today.remaining === undefined) {
          Left is counted by this app, as Google does not tell it.
        }
        <a href="https://aistudio.google.com/rate-limit" target="_blank" rel="noopener noreferrer"
          >See it in Google AI Studio<span class="sr-only"> (opens in a new tab)</span></a
        >
      </p>
    }
  `,
  styles: `
    :host {
      display: block;
      padding: 0 0 8px 24px;
      color: var(--muted);
      font-size: var(--text-xs);
    }
    p {
      margin: 0 0 2px;
    }
    b {
      color: var(--text);
    }
    progress {
      width: 100%;
      height: 6px;
      accent-color: var(--primary);
    }
    a {
      color: var(--text);
      text-decoration: underline;
    }
  `,
})
export class ProviderUsageComponent {
  readonly usage = input.required<LlmProviderUsage>();
  readonly label = input.required<string>();

  protected readonly problems = PROBLEMS;

  /** Of the daily limit; from the provider when it says what is left, else from this app's own count. */
  protected readonly used = computed(() => {
    const { dailyLimit, remaining, requests } = this.usage();
    if (dailyLimit === undefined) {
      return null;
    }
    return remaining === undefined ? Math.min(requests, dailyLimit) : dailyLimit - remaining;
  });
  protected readonly left = computed(() => (this.usage().dailyLimit ?? 0) - (this.used() ?? 0));
}
