import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { DocumentsComponent } from './documents.component';

const stored = (id: number, fileType: string, topics: string[]) => ({
  id,
  fileName: `file-${id}.${fileType.toLowerCase()}`,
  fileType,
  sizeBytes: 2048,
  storedBytes: 1024,
  uploadedAt: '2026-01-01T00:00:00',
  arranged: false,
  topics: topics.map((name) => ({ name, roles: [] })),
});

describe('documents page', () => {
  it('shows each file once, opens a PDF directly and others on the reading page', () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])] });
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(DocumentsComponent);
    const page = fixture.nativeElement as HTMLElement;

    http.expectOne('/api/v1/documents').flush([stored(1, 'PDF', ['Java', 'Spring']), stored(2, 'DOCX', [])]);
    http.match('/api/v1/users/me').forEach((request) => request.flush({ admin: false }));
    fixture.detectChanges();

    const links = [...page.querySelectorAll('a.open')].map((link) => link.getAttribute('href'));
    expect(links).toEqual(['/api/v1/documents/1/file', '/documents/2']);
  });

  it('uploads several files in turn, keeping on after a refused one, then groups them', () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])] });
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(DocumentsComponent);
    const page = fixture.nativeElement as HTMLElement;
    http.expectOne('/api/v1/documents').flush([]);
    http.match('/api/v1/users/me').forEach((request) => request.flush({ admin: false }));
    fixture.detectChanges();

    const input = page.querySelector<HTMLInputElement>('input[type=file]')!;
    Object.defineProperty(input, 'files', { value: [new File(['a'], 'a.txt'), new File(['b'], 'b.txt')] });
    input.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    page.querySelector<HTMLButtonElement>('.btn-primary')!.click();
    http.expectOne('/api/v1/documents').flush({ detail: 'Already kept' }, { status: 409, statusText: 'Conflict' });
    http.expectOne('/api/v1/documents').flush(stored(2, 'TXT', []));
    fixture.detectChanges();
    expect(page.querySelector('.load-error')?.textContent).toContain('a.txt');

    Array.from(page.querySelectorAll('button'))
      .find((each) => each.textContent!.trim() === 'Rearrange')!
      .click();
    http
      .expectOne('/api/v1/documents/rearrange')
      .flush([{ ...stored(2, 'TXT', []), arranged: true, groupRole: 'Java Developer', groupTopic: 'Core Java' }]);
    fixture.detectChanges();
    expect(page.querySelector('.page-shell h2')?.textContent).toBe('Java Developer › Core Java');
  });
});
