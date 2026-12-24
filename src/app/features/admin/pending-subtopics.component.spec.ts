import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { PendingSubtopicsComponent } from './pending-subtopics.component';

describe('PendingSubtopicsComponent', () => {
  it('approves everything that waits', () => {
    // jsdom has no modal dialogs.
    HTMLDialogElement.prototype.showModal ??= function () {
      this.open = true;
    };
    HTMLDialogElement.prototype.close ??= function () {
      this.open = false;
    };
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(PendingSubtopicsComponent);
    const row = { role: 'Developer', topic: 'Java', questions: 0 };
    http.expectOne('/api/v1/admin/catalog/subtopics/pending').flush([
      { ...row, catalogSubtopicId: 3, name: 'Records' },
      { ...row, catalogSubtopicId: 4, name: 'Streams' },
    ]);
    fixture.detectChanges();
    const page = fixture.nativeElement as HTMLElement;

    [...page.querySelectorAll('button')].find((button) => button.textContent!.trim() === 'Approve all')!.click();

    const approval = http.expectOne('/api/v1/admin/catalog/subtopics/approve');
    expect(approval.request.body).toEqual({ ids: [3, 4] });
    approval.flush(null);
    http.expectOne('/api/v1/admin/catalog/subtopics/pending').flush([]);
    fixture.detectChanges();
    expect(page.textContent).not.toContain('Waiting for approval');
  });
});
