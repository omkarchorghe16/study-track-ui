import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { PracticeAttemptComponent } from './practice-attempt.component';

const attempt = (result?: string, finishedAt?: string) => ({
  id: 3,
  topicId: 1,
  topicName: 'Java',
  startedAt: '',
  finishedAt,
  scorePercent: result ? 100 : 0,
  questions: [{ itemId: 9, title: 'What is a map?', difficulty: 'EASY', subtopicName: 'Maps', result }],
});

describe('PracticeAttemptComponent', () => {
  it('reveals, marks and finishes a test', () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])] });
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(PracticeAttemptComponent);
    fixture.componentRef.setInput('id', '3');
    fixture.detectChanges();
    http.expectOne('/api/v1/practice/3').flush(attempt());
    fixture.detectChanges();

    const page = fixture.nativeElement as HTMLElement;
    const press = (label: string) => {
      [...page.querySelectorAll('button')].find((button) => button.textContent!.trim() === label)!.click();
      fixture.detectChanges();
    };
    http.expectOne('/api/v1/items/9').flush({ id: 9, title: 'What is a map?', answerHtml: '<p>Keys to values.</p>' });
    fixture.detectChanges();
    press('Show answer');
    press('I got it');
    const marked = http.expectOne('/api/v1/practice/3/answers/9');
    expect(marked.request.body).toEqual({ result: 'CORRECT' });
    marked.flush(attempt('CORRECT'));
    press('Finish test');
    http.expectOne('/api/v1/practice/3/finish').flush(attempt('CORRECT', 'now'));
    fixture.detectChanges();

    expect(page.textContent).toContain('100%');
    fixture.destroy();
  });
});
