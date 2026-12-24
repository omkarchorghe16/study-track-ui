import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { QuestionDraftsComponent } from './question-drafts.component';

describe('QuestionDraftsComponent', () => {
  it('generates for a subtopic without questions', () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(QuestionDraftsComponent);
    const page = fixture.nativeElement as HTMLElement;
    const press = (label: string) => {
      [...page.querySelectorAll('button')].find((button) => button.textContent!.trim() === label)!.click();
      fixture.detectChanges();
    };
    const load = (coverage: object[]) => {
      http.expectOne('/api/v1/admin/catalog/topics/7/coverage').flush(coverage);
      fixture.detectChanges();
    };
    const draft = {
      id: 4,
      catalogSubtopicId: 9,
      path: 'Maps',
      type: 'THEORY',
      difficulty: 'EASY',
      question: 'What is a map?',
      answer: 'Keys.',
      options: [],
    };
    http
      .expectOne('/api/v1/admin/catalog/visibility')
      .flush([{ id: 1, name: 'Java', visible: true, topics: [{ id: 7, name: 'Core Java', visible: true, questionCount: 0 }] }]);
    load([{ catalogSubtopicId: 9, path: 'Maps', published: 0, drafts: 0 }]);

    press('Generate questions');
    http.expectOne('/api/v1/admin/catalog/subtopics/9/drafts').flush([draft]);
    load([{ catalogSubtopicId: 9, path: 'Maps', published: 1, drafts: 0 }]);
    expect(page.textContent).toContain('1 of 1 subtopics have questions');
  });
});
