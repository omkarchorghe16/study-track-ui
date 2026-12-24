import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { QuestionDraftsComponent } from './question-drafts.component';

describe('QuestionDraftsComponent', () => {
  it('starts with nothing picked, then adds missing subtopics before writing questions', () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(QuestionDraftsComponent);
    http.match('/api/v1/admin/catalog/subtopics/pending').forEach((request) => request.flush([]));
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
    fixture.detectChanges();
    const [role, topic] = Array.from(page.querySelectorAll('select'));
    expect(role.selectedOptions[0].textContent).toBe('Select role');
    expect(page.querySelector<HTMLButtonElement>('button.btn-primary')!.disabled).toBe(true);
    const pick = (select: HTMLSelectElement, value: string) => {
      select.value = value;
      select.dispatchEvent(new Event('change'));
      fixture.detectChanges();
    };
    pick(role, '1');
    pick(topic, '7');
    load([]);

    press('Generate questions');
    http.expectOne('/api/v1/admin/catalog/topics/7/subtopics/missing').flush(['Maps']);
    // The list on screen and the writer both ask for the subtopics, now that one was added.
    fixture.detectChanges();
    const maps = [{ catalogSubtopicId: 9, path: 'Maps', published: 0, drafts: 0 }];
    http.match('/api/v1/admin/catalog/topics/7/coverage').forEach((request) => request.flush(maps));
    http.expectOne('/api/v1/admin/catalog/subtopics/9/drafts').flush([draft]);
    // The effect that reloads the counts runs with the next change detection.
    fixture.detectChanges();
    load([{ catalogSubtopicId: 9, path: 'Maps', published: 1, drafts: 0 }]);
    expect(page.textContent).toContain('1 of 1 subtopics have questions');
  });
});
