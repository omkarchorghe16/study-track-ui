import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { InterviewComponent } from './interview.component';

const attempt = (result?: string) => ({
  id: 4,
  topicId: 1,
  topicName: 'Java',
  startedAt: '',
  scorePercent: 0,
  questions: [{ itemId: 9, title: 'Which one is a map?', difficulty: 'EASY', subtopicName: 'Maps', result }],
});

describe('InterviewComponent', () => {
  it('hides the answer while asking, marks the pick and then reviews', () => {
    sessionStorage.clear();
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])] });
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(InterviewComponent);
    fixture.componentRef.setInput('id', '4');
    fixture.detectChanges();
    http.expectOne('/api/v1/practice/4').flush(attempt());
    fixture.detectChanges();
    http.expectOne('/api/v1/items/9').flush({ id: 9, choices: ['List', 'HashMap'], correctOption: 1, answerHtml: '<p>Keys.</p>' });
    fixture.detectChanges();

    const page = fixture.nativeElement as HTMLElement;
    const press = (label: string) => {
      [...page.querySelectorAll('button')].find((button) => button.textContent!.includes(label))!.click();
      fixture.detectChanges();
    };
    press('HashMap');
    expect(page.textContent).not.toContain('Keys.');
    expect(page.textContent).not.toContain('right');
    press('Finish answering');
    const marked = http.expectOne('/api/v1/practice/4/answers/9');
    expect(marked.request.body).toEqual({ result: 'CORRECT' });
    marked.flush(attempt('CORRECT'));
    fixture.detectChanges();

    expect(page.textContent).toContain('Interview review');
    expect(page.querySelector('app-answer-check')).toBeNull();
    expect(page.textContent).toContain('Keys.');
    expect(page.textContent).toContain('Your pick: HashMap');
    fixture.destroy();
  });
});
