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

  it('names refused files in one message, keeps on, and lists my roles first after grouping', () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])] });
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(DocumentsComponent);
    const page = fixture.nativeElement as HTMLElement;
    http.expectOne('/api/v1/documents').flush([]);
    http.match('/api/v1/users/me').forEach((request) => request.flush({ admin: false }));
    fixture.detectChanges();

    const input = page.querySelector<HTMLInputElement>('input[type=file]')!;
    const files = ['a.txt', 'b.txt', 'c.txt'].map((name) => new File([name], name));
    Object.defineProperty(input, 'files', { value: files });
    input.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    page.querySelector<HTMLButtonElement>('.btn-primary')!.click();
    const conflict = { status: 409, statusText: 'Conflict' };
    http.expectOne('/api/v1/documents').flush({ detail: 'Already kept' }, conflict);
    http.expectOne('/api/v1/documents').flush({ detail: 'Already kept' }, conflict);
    http.expectOne('/api/v1/documents').flush(stored(2, 'TXT', []));
    fixture.detectChanges();
    expect(Array.from(page.querySelectorAll('.load-error'), (each) => each.textContent!.trim())).toEqual([
      'Not saved: a.txt, b.txt are already in your documents.',
    ]);
    expect(page.querySelector('.saved')!.textContent).toContain('c.txt saved successfully.');

    Array.from(page.querySelectorAll('button'))
      .find((each) => each.textContent!.trim() === 'Rearrange')!
      .click();
    const filed = (id: number, role: string, myRole: boolean) => ({
      ...stored(id, 'TXT', []),
      arranged: true,
      groupRole: role,
      groupTopic: 'Git',
      myRole,
    });
    http.expectOne('/api/v1/documents/rearrange').flush([filed(1, 'Android Developer', false), filed(2, 'Java Developer', true)]);
    fixture.detectChanges();
    expect(Array.from(page.querySelectorAll('.page-shell h2'), (each) => each.textContent)).toEqual([
      'Java Developer › Git',
      'Android Developer › Git',
    ]);
  });
});
