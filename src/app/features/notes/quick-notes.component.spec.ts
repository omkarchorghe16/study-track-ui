import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { QuickNotesComponent } from './quick-notes.component';

const note = (id: number, title: string, done: boolean) => ({ id, title, body: '', done, createdAt: '', updatedAt: '' });

describe('quick notes', () => {
  function open(notes: unknown[]) {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(QuickNotesComponent);
    http.expectOne('/api/v1/notes').flush(notes);
    fixture.detectChanges();
    return { http, fixture, page: fixture.nativeElement as HTMLElement };
  }

  function write(page: HTMLElement, text: string, line = 0): HTMLTextAreaElement {
    const box = page.querySelectorAll('textarea')[line];
    box.value = text;
    box.dispatchEvent(new Event('input'));
    return box;
  }

  const boxes = (page: HTMLElement) => [...page.querySelectorAll('textarea')].map((box) => box.value);

  it('creates a new note when its line is left, then sends what was typed during the save', () => {
    const { http, fixture, page } = open([]);
    expect(page.querySelectorAll('textarea').length).toBe(6);

    const box = write(page, 'Learn');
    box.dispatchEvent(new Event('blur'));
    const created = http.expectOne('/api/v1/notes');
    expect(created.request.method).toBe('POST');
    write(page, 'Learn records');
    box.dispatchEvent(new Event('blur'));
    created.flush({ ...note(7, '', false), body: 'Learn' });

    const updated = http.expectOne('/api/v1/notes/7');
    expect(updated.request.body).toEqual({ title: '', body: 'Learn records', done: false });
    updated.flush(note(7, '', false));
    fixture.detectChanges();
    expect(page.querySelector('.status')?.textContent).toContain('Saved');
    http.verify();
  });

  it('gives every line its own checkbox and saves a tick at once', () => {
    const { http, fixture, page } = open([{ ...note(1, '', false), body: '[x] Records\nStreams' }]);
    expect(boxes(page).slice(0, 2)).toEqual(['Records', 'Streams']);
    expect(page.querySelector('.status')?.textContent).toContain('Saved');

    page.querySelector<HTMLInputElement>('input[aria-label="Done: note 1, line 2"]')!.click();

    expect(http.expectOne('/api/v1/notes/1').request.body).toEqual({ title: '', body: '[x] Records\n[x] Streams', done: true });
    fixture.destroy();
  });

  it('starts a new line at a line break', () => {
    const { fixture, page } = open([{ ...note(1, '', false), body: 'One' }]);

    write(page, 'One\nTwo');
    fixture.detectChanges();

    expect(boxes(page).slice(0, 2)).toEqual(['One', 'Two']);
    expect(page.querySelector('input[aria-label="Done: note 1, line 2"]')).not.toBeNull();
    fixture.destroy();
  });

  it('has a delete button on every square', () => {
    const { fixture, page } = open([]);

    page.querySelector<HTMLButtonElement>('button[aria-label="Delete note 1"]')!.click();
    fixture.detectChanges();

    expect(page.querySelectorAll('article').length).toBe(5);
  });
});
