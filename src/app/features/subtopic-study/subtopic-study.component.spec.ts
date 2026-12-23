import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { SubtopicStudyComponent } from './subtopic-study.component';

const summary = (id: number, title: string) => ({
  id,
  subtopicId: 5,
  itemType: 'QUESTION',
  title,
  difficulty: 'EASY',
  tags: [],
  sortOrder: id,
  hasAnswer: true,
  status: 'NOT_STARTED',
  bookmarked: false,
  updatedAt: '',
});

describe('SubtopicStudyComponent', () => {
  it('starts at the resumed question, reveals the answer and saves Done', async () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])] });
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(SubtopicStudyComponent);
    fixture.componentRef.setInput('id', '5');
    fixture.detectChanges();

    http.expectOne('/api/v1/subtopics/5').flush({ id: 5, topicId: 2, name: 'Collections' });
    http
      .expectOne((request) => request.url === '/api/v1/subtopics/5/items')
      .flush({ items: [summary(1, 'First?'), summary(2, 'Second?')], page: 0, size: 100, totalItems: 2, totalPages: 1 });
    http.expectOne((request) => request.url === '/api/v1/sessions/resume').flush({ topicId: 2, itemId: 2 });
    fixture.detectChanges();
    http.expectOne('/api/v1/items/2').flush({ id: 2, answerHtml: '<p>Because.</p>' });
    fixture.detectChanges();

    const page = fixture.nativeElement as HTMLElement;
    expect(page.textContent).toContain('Question 2 of 2');
    expect(page.textContent).not.toContain('Because.');

    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
    fixture.detectChanges();
    expect(page.textContent).toContain('Because.');

    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'd', bubbles: true }));
    const saved = http.expectOne('/api/v1/items/2/progress');
    expect(saved.request.body).toEqual({ status: 'DONE' });
    saved.flush({ status: 'DONE', bookmarked: false, reviewCount: 0 });
    fixture.detectChanges();
    expect(page.textContent).toContain('1 done');
  });
});
