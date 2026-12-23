import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router, provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { CommandPaletteComponent } from './command-palette.component';

describe('CommandPaletteComponent', () => {
  beforeEach(() => {
    HTMLDialogElement.prototype.showModal ??= function () {
      this.open = true;
    };
    HTMLDialogElement.prototype.close ??= function () {
      this.open = false;
    };
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])] });
  });

  it('lists matching topics, subtopics and questions, and opens a subtopic', () => {
    vi.useFakeTimers();
    const http = TestBed.inject(HttpTestingController);
    const navigate = spyOnNavigate();
    const fixture = TestBed.createComponent(CommandPaletteComponent);
    fixture.componentInstance.open();
    http.expectOne('/api/v1/topics').flush([
      { id: 1, name: 'Multithreading' },
      { id: 2, name: 'SQL' },
    ]);
    const page = fixture.nativeElement as HTMLElement;
    const box = page.querySelector('input')!;

    box.value = 'multi-threading';
    box.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    vi.advanceTimersByTime(300);
    http
      .expectOne('/api/v1/subtopics/search?q=multi-threading&limit=10')
      .flush([{ subtopicId: 7, name: 'Threads', path: 'Threads', topicId: 1, topicName: 'Java', itemCount: 3 }]);
    for (const request of http.match((each) => each.url === '/api/v1/items/search')) {
      request.flush({ items: [{ itemId: 4, title: 'What is a thread?', subtopicId: 7, topicName: 'Java' }] });
    }
    fixture.detectChanges();

    const options = Array.from(page.querySelectorAll<HTMLElement>('[role="option"]'));
    expect(options.map((option) => option.querySelector('span')!.textContent)).toEqual([
      'Multithreading',
      'Threads',
      'What is a thread?',
      'All questions matching “multi-threading”',
    ]);
    options[1].click();
    expect(navigate.calls).toEqual([['/subtopics', 7, 'study']]);
    vi.useRealTimers();
  });

  function spyOnNavigate(): { calls: unknown[][] } {
    const calls: unknown[][] = [];
    TestBed.inject(Router).navigate = (commands) => {
      calls.push([...commands]);
      return Promise.resolve(true);
    };
    return { calls };
  }
});
