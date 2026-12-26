import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { DocumentPreviewComponent } from './document-preview.component';

const question = (topic: string | null, html: string) => ({
  topic,
  subtopic: topic && 'Maps',
  newTopic: false,
  newSubtopic: false,
  roles: ['Role'],
  suggestedRole: 'Role',
  questionHtml: topic && html,
  answerHtml: '<p><img src="data:image/png;base64,iVBORw0KGgo=" alt=""></p>',
});

describe('document preview', () => {
  it('shows clear questions with the original wording and saves nothing by default', () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(DocumentPreviewComponent);
    const page = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();

    const input = page.querySelector<HTMLInputElement>('input[type=file]')!;
    expect(input.multiple).toBe(false);
    Object.defineProperty(input, 'files', { value: { item: () => new File(['x'], 'notes.docx') } });
    input.dispatchEvent(new Event('change'));
    http.expectOne((r) => r.url.endsWith('/check')).flush({ hash: 'a'.repeat(64) });
    fixture.detectChanges();
    page.querySelector<HTMLButtonElement>('button')!.click();
    const item = { ...question('Java', '<p>What is a Map in Java?</p>'), originalQuestionHtml: '<p>map?</p>' };
    http.expectOne((r) => r.params.get('part') === '0').flush({ parts: 1, items: [item] });
    const record = http.expectOne((r) => r.url.endsWith('/previewed'));
    expect(record.request.params.get('keep')).toBe('false');
    // Repeats are looked for in both wordings.
    expect(record.request.body.questions).toEqual(['<p>map?</p>']);
    expect(record.request.body.clearer).toEqual(['<p>What is a Map in Java?</p>']);
    record.flush({ duplicates: [] });
    fixture.detectChanges();

    expect(page.querySelector('.question')?.textContent).toContain('What is a Map in Java?');
    expect(page.querySelector('details')?.textContent).toContain('map?');
    expect(page.querySelector('.btn-success')).toBeNull();
    expect(page.querySelector('select')).toBeNull();
    http.verify();
  });

  it('with saving on, reads every part, then lists the questions by topic with their pictures', () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(DocumentPreviewComponent);
    fixture.componentRef.setInput('allowSave', true);
    const page = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();

    const input = page.querySelector<HTMLInputElement>('input[type=file]')!;
    Object.defineProperty(input, 'files', { value: { item: () => new File(['x'], 'notes.docx') } });
    input.dispatchEvent(new Event('change'));
    http.expectOne((r) => r.url.endsWith('/check')).flush({ hash: 'a'.repeat(64) });
    fixture.detectChanges();
    page.querySelector<HTMLButtonElement>('button')!.click();

    http.expectOne((r) => r.params.get('part') === '0').flush({ parts: 2, items: [question('Java', '<p>First?</p>')] });
    http.expectOne((r) => r.params.get('part') === '1').flush({ parts: 2, items: [question('Java', '<p>Second?</p>')] });
    const record = http.expectOne((r) => r.url.endsWith('/previewed'));
    expect(record.request.params.get('keep')).toBe('true');
    expect(record.request.body.questions).toEqual(['<p>First?</p>', '<p>Second?</p>']);
    record.flush({ duplicates: [{ index: 1, source: 'the catalog', blocked: true }] });
    http.expectOne('/api/v1/admin/catalog/visibility').flush([{ name: 'Role', topics: [] }]);
    fixture.detectChanges();

    expect(page.querySelector('.success')?.textContent).toContain('1 new and 1 duplicate');
    expect(page.textContent).toContain('Duplicate: already in the catalog');
    expect(page.querySelector('.summary')?.textContent).toContain('2 questions about 1 topics');
    expect(page.textContent).toContain('Second?');
    page.querySelector<HTMLButtonElement>('.btn-success')!.click();
    const saved = http.expectOne('/api/v1/admin/catalog/documents/questions');
    // Only the question that is not a duplicate, under the suggested role.
    expect(saved.request.body.questions).toEqual([expect.objectContaining({ role: 'Role', topic: 'Java', questionHtml: '<p>First?</p>' })]);
    saved.flush({ saved: 1, duplicates: 0, rejected: [] });
    fixture.detectChanges();
    expect(page.textContent).toContain('Saved 1 question, waiting for approval');
    expect(page.querySelector('img')?.getAttribute('src')).toContain('data:image/png');
    http.verify();
  });
});
