import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { stubVoice } from '../../../testing/voice';
import { DiscussionPanelComponent } from './discussion-panel.component';

describe('DiscussionPanelComponent', () => {
  it('sends a suggestion about the question and shows the reply', () => {
    const voice = stubVoice();
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(DiscussionPanelComponent);
    fixture.componentRef.setInput('itemId', 7);
    fixture.detectChanges();
    http.expectOne('/api/v1/discussions?itemId=7').flush({ messages: [], remainingToday: 30 });
    fixture.detectChanges();

    const page = fixture.nativeElement as HTMLElement;
    page.querySelector<HTMLButtonElement>('.suggestions button')!.click();
    const sent = http.expectOne('/api/v1/discussions');
    expect(sent.request.body).toEqual({ itemId: 7, message: 'Explain it more simply' });
    sent.flush({ messages: [{ id: 2, role: 'ASSISTANT', content: '<b>Plain</b>', createdAt: '' }], remainingToday: 29 });
    fixture.detectChanges();

    expect(page.textContent).toContain('<b>Plain</b>');
    expect(page.textContent).toContain('29 messages left today');

    page.querySelector<HTMLButtonElement>('[aria-label="Listen to this reply"]')!.click();
    expect(voice.spoken[0].text).toBe('<b>Plain</b>.');
    fixture.destroy();
    vi.unstubAllGlobals();
  });
});
