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
  topics: topics.map((name) => ({ name, roles: [] })),
});

describe('documents page', () => {
  it('lists a file under each of its topics, opens a PDF directly and others on the reading page', () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])] });
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(DocumentsComponent);
    const page = fixture.nativeElement as HTMLElement;

    http.expectOne('/api/v1/documents').flush([stored(1, 'PDF', ['Java', 'Spring']), stored(2, 'DOCX', [])]);
    http.match('/api/v1/users/me').forEach((request) => request.flush({ admin: false }));
    fixture.detectChanges();

    const headings = [...page.querySelectorAll('.group h2')].map((heading) => heading.textContent);
    expect(headings).toEqual(['Java', 'Spring', 'No topic found']);
    const links = [...page.querySelectorAll('li a:not(.btn)')].map((link) => link.getAttribute('href'));
    expect(links).toEqual(['/api/v1/documents/1/file', '/api/v1/documents/1/file', '/documents/2']);
  });
});
