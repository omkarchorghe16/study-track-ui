import { Component, input, output } from '@angular/core';

/** A load failure, announced to screen readers, with Retry when the page can try again. */
@Component({
  selector: 'app-error-banner',
  template: `
    <p class="load-error" role="alert">
      {{ message() }}
      @if (retryable()) {
        <button type="button" class="btn btn-small" (click)="retry.emit()">Retry</button>
      }
    </p>
  `,
})
export class ErrorBannerComponent {
  readonly message = input.required<string | null>();
  readonly retryable = input(false);
  readonly retry = output<void>();
}
