import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { QuestionPreviewComponent } from './question-preview.component';

describe('QuestionPreviewComponent', () => {
  it('imports only the new rows that stay ticked', () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(QuestionPreviewComponent);
    const questions = [{ question: 'One?' }, { question: 'Two?' }, { question: 'Three?' }];
    fixture.componentRef.setInput('questions', questions);
    fixture.detectChanges();
    http.expectOne('/api/v1/admin/catalog/questions/preview').flush([{ status: 'NEW' }, { status: 'DUPLICATE' }, { status: 'NEW' }]);
    fixture.detectChanges();
    const page = fixture.nativeElement as HTMLElement;
    expect(page.textContent).toContain('2 new, 1 duplicates, 0 need a fix.');

    page.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')[2].click();
    fixture.detectChanges();
    page.querySelector<HTMLButtonElement>('button')!.click();

    expect(http.expectOne('/api/v1/admin/catalog/questions/import').request.body).toEqual([questions[0]]);
  });
});
