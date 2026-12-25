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

  function write(page: HTMLElement, text: string): HTMLTextAreaElement {
    const body = page.querySelector('textarea')!;
    body.value = text;
    body.dispatchEvent(new Event('input'));
    return body;
  }

  it('creates a new note when its field is left, then sends what was typed during the save', () => {
    const { http, fixture, page } = open([]);
    expect(page.querySelectorAll('textarea').length).toBe(6);

    const body = write(page, 'Learn');
    body.dispatchEvent(new Event('blur'));
    const created = http.expectOne('/api/v1/notes');
    expect(created.request.method).toBe('POST');
    write(page, 'Learn records');
    body.dispatchEvent(new Event('blur'));
    created.flush({ ...note(7, '', false), body: 'Learn' });

    const updated = http.expectOne('/api/v1/notes/7');
    expect(updated.request.body).toEqual({ title: '', body: 'Learn records', done: false });
    updated.flush(note(7, '', false));
    fixture.detectChanges();
    expect(page.querySelector('.status')?.textContent).toContain('Saved');
    http.verify();
  });

  it('saves a tick at once and leaves the note in its square, oldest first', () => {
    // The API lists the newest first.
    const { http, fixture, page } = open([note(2, 'Second', false), note(1, 'First', false)]);

    page.querySelector<HTMLInputElement>('input[type=checkbox]')!.click();
    fixture.detectChanges();

    expect(http.expectOne('/api/v1/notes/1').request.body).toEqual({ title: '', body: 'First', done: true });
    const bodies = [...page.querySelectorAll('textarea')].map((box) => box.value);
    expect(bodies).toEqual(['First', 'Second', '', '', '', '']);
  });
});
