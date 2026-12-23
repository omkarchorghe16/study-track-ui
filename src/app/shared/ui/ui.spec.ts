import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { EmptyStateComponent } from './empty-state.component';
import { ErrorBannerComponent } from './error-banner.component';

@Component({
  imports: [ErrorBannerComponent, EmptyStateComponent],
  template: `<app-error-banner message="No answer." [retryable]="true" (retry)="tries = tries + 1" />
    <app-empty-state><p>Nothing yet.</p></app-empty-state>`,
})
class HostComponent {
  tries = 0;
}

describe('shared UI', () => {
  it('announces an error, retries, and shows the empty text in a card', async () => {
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    const page = fixture.nativeElement as HTMLElement;
    expect(page.querySelector('[role=alert]')?.textContent).toContain('No answer.');
    page.querySelector('button')!.click();
    expect(fixture.componentInstance.tries).toBe(1);
    expect(page.querySelector('app-empty-state.card')?.textContent).toContain('Nothing yet.');
  });
});
