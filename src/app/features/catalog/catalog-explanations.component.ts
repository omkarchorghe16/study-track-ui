import { Component, DestroyRef, inject, signal } from '@angular/core';
import { Subscription, switchMap, takeWhile, timer } from 'rxjs';
import { PrefillStatus } from '../../core/models/explanation.models';
import { apiErrorMessage } from '../../core/services/api-error';
import { ExplanationsService } from '../../core/services/explanations.service';
import { ToastService } from '../../core/services/toast.service';
import { ErrorBannerComponent } from '../../shared/ui/error-banner.component';

const POLL_MS = 3000;

/**
 * Admin-only panel: writes the AI explanations of the catalog's questions once, so users find them saved. The AI is
 * only called when this button is pressed, one question at a time and slowly enough for a free API key.
 */
@Component({
  selector: 'app-catalog-explanations',
  imports: [ErrorBannerComponent],
  standalone: true,
  template: `
    <section class="card panel" aria-labelledby="prefill-heading">
      <h2 id="prefill-heading"><span aria-hidden="true">✨</span> AI explanations for the catalog</h2>
      <h3>What this page does</h3>
      <ul class="text-muted">
        <li>Each question has a short answer. Learners can also open a longer "AI explanation" of it.</li>
        <li>
          Normally that explanation is written the first time someone asks for it, so they wait for the AI. It is then saved for everyone.
        </li>
        <li>This button writes all the missing explanations now, so nobody has to wait later.</li>
        <li>
          It is optional. It uses AI calls (provider and model from Settings), works in the background, and with a free key may stop at a
          limit; start it again later to continue.
        </li>
      </ul>
      @if (status(); as current) {
        <p role="status" class="state">
          <b>{{ current.questions - current.missing }}</b> of <b>{{ current.questions }}</b> catalog questions have a saved explanation.
          @if (current.state === 'RUNNING') {
            Writing now: {{ current.completed + current.failed }} of {{ current.total }} done{{
              current.failed ? ' (' + current.failed + ' failed)' : ''
            }}.
          }
        </p>
        @if (current.state === 'FAILED') {
          <p class="load-error" role="alert">The run stopped: {{ current.message }}</p>
        }
        <button
          type="button"
          class="btn btn-primary"
          [disabled]="current.state === 'RUNNING' || current.missing === 0 || starting()"
          (click)="start()"
        >
          {{
            current.state === 'RUNNING'
              ? 'Writing…'
              : current.missing === 0
                ? 'All catalog questions are explained'
                : (current.completed || current.state === 'FAILED' ? 'Continue' : 'Pre-fill') + ' with AI (' + current.missing + ' left)'
          }}
        </button>
      }
      @if (error()) {
        <app-error-banner [message]="error()" />
      }
    </section>
  `,
  styles: [
    `
      .panel {
        padding: 18px;
        margin-top: 24px;
      }
      .panel h2 {
        margin: 0 0 6px;
        font-size: 1rem;
      }
      .panel h3 {
        font-size: 0.9rem;
        margin: 0;
      }
      .panel p,
      .panel ul {
        margin: 0 0 12px;
        font-size: 0.82rem;
      }
      .state {
        font-size: 0.84rem;
      }
    `,
  ],
})
export class CatalogExplanationsComponent {
  private readonly explanationsService = inject(ExplanationsService);
  private readonly toastService = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private polling: Subscription | null = null;

  protected readonly status = signal<PrefillStatus | null>(null);
  protected readonly starting = signal(false);
  protected readonly error = signal<string | null>(null);

  constructor() {
    this.destroyRef.onDestroy(() => this.polling?.unsubscribe());
    this.explanationsService.getCatalogPrefillStatus().subscribe({
      // A run started earlier keeps being followed.
      next: (status) => this.follow(status),
      error: (error: unknown) => this.error.set(apiErrorMessage(error, 'Could not read the pre-fill status.')),
    });
  }

  protected start(): void {
    this.starting.set(true);
    this.error.set(null);
    this.explanationsService.startCatalogPrefill().subscribe({
      next: (status) => {
        this.starting.set(false);
        this.follow(status);
      },
      error: (error: unknown) => {
        this.starting.set(false);
        this.error.set(apiErrorMessage(error, 'Could not start the pre-fill.'));
      },
    });
  }

  /** Shows the status and, while the run is going, asks for its progress every few seconds. */
  private follow(first: PrefillStatus): void {
    this.polling?.unsubscribe();
    this.status.set(first);
    if (first.state !== 'RUNNING') {
      return;
    }
    this.polling = timer(POLL_MS, POLL_MS)
      .pipe(
        switchMap(() => this.explanationsService.getCatalogPrefillStatus()),
        takeWhile((status) => status.state === 'RUNNING', true),
      )
      .subscribe({
        next: (status) => {
          this.status.set(status);
          if (status.state === 'COMPLETED') {
            this.toastService.showSuccess(`${status.completed} explanations written.`);
          }
        },
        error: () => undefined,
      });
  }
}
