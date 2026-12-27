import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, input } from '@angular/core';
import { LlmProviderProblem, LlmProviderUsage } from '../../core/models/llm-settings.models';

const PROBLEMS: Record<LlmProviderProblem, { title: string; meaning: string }> = {
  DAY_LIMIT: { title: 'Daily limit reached', meaning: 'The provider answers no more requests today.' },
  BUSY: { title: 'Busy', meaning: 'Overloaded or not reachable, not the daily limit.' },
  SETTINGS: { title: 'Key or model rejected', meaning: 'Check the API key, model and address.' },
};

/** What each model of one AI provider was asked today, and how much of its daily limit is used where the provider tells it. */
@Component({
  selector: 'app-provider-usage',
  imports: [DatePipe, DecimalPipe],
  template: `
    @for (today of usages(); track today.model) {
      <p>
        <b>{{ today.model }}</b>
        @if (today.lastFailure; as problem) {
          <span class="badge" [class.down]="problem !== 'BUSY'" [class.neutral]="problem === 'BUSY'">{{ problems[problem].title }}</span>
          {{ problems[problem].meaning }} Last failed at {{ today.lastFailedAt | date: 'shortTime' }}.
          @if (today.pausedUntil) {
            Not asked again until {{ today.pausedUntil | date: 'MMM d, h:mm a' }}.
          }
        }
      </p>
      @if (today.used !== null) {
        <progress [value]="today.used" [max]="today.dailyLimit" [attr.aria-label]="today.model + ' daily limit used'"></progress>
        <p>
          <b>{{ today.used | number }} of {{ today.dailyLimit | number }}</b> requests used today, {{ today.left | number }} left
          @if (today.remaining !== undefined && today.toldAt) {
            (told by the provider at {{ today.toldAt | date: 'shortTime' }})
          }
        </p>
      }
      <p class="last">
        This app: {{ today.requests | number }} {{ today.requests === 1 ? 'request' : 'requests' }}
        @if (today.failedRequests) {
          ({{ today.failedRequests | number }} failed)
        }
        and {{ today.tokens | number }} tokens today
      </p>
    }
    @if (provider() === 'GROQ' && hasUnknownLimit()) {
      <p>The daily limit shows after the next Groq request.</p>
    }
    @if (provider() === 'GEMINI') {
      <p>
        Asked in this order, each with its own free limit. Google tells a limit only once it is reached; until then this app counts.
        <a href="https://aistudio.google.com/rate-limit" target="_blank" rel="noopener noreferrer"
          >See the limits in Google AI Studio<span class="sr-only"> (opens in a new tab)</span></a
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
    .last {
      margin-bottom: 8px;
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
  /** The models of one provider, in the order they are asked. */
  readonly usage = input.required<LlmProviderUsage[]>();

  protected readonly problems = PROBLEMS;
  protected readonly provider = computed(() => this.usage()[0]?.provider);
  protected readonly hasUnknownLimit = computed(() => this.usage().some((each) => each.dailyLimit === undefined));
  protected readonly usages = computed(() =>
    this.usage().map((each) => {
      const used = usedOf(each);
      return { ...each, used, left: (each.dailyLimit ?? 0) - (used ?? 0) };
    }),
  );
}

/** Of the daily limit; from the provider when it says what is left, else from this app's own count. */
function usedOf({ dailyLimit, remaining, requests }: LlmProviderUsage): number | null {
  if (dailyLimit === undefined) {
    return null;
  }
  return remaining === undefined ? Math.min(requests, dailyLimit) : dailyLimit - remaining;
}
