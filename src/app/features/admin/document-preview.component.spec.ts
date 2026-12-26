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
  questionHtml: topic && html,
  answerHtml: '<p><img src="data:image/png;base64,iVBORw0KGgo=" alt=""></p>',
});

describe('document preview', () => {
  it('reads every part, then lists the questions by topic with their pictures', () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(DocumentPreviewComponent);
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
    expect(record.request.body.questions).toEqual(['First?', 'Second?']);
    record.flush({ duplicates: [{ index: 1, source: 'the catalog' }] });
    fixture.detectChanges();

    expect(page.querySelector('.success')?.textContent).toContain('1 new and 1 duplicate');
    expect(page.textContent).toContain('Duplicate: already in the catalog');
    expect(page.querySelector('.summary')?.textContent).toContain('2 questions about 1 topics');
    expect(page.textContent).toContain('Second?');
    expect(page.querySelector('img')?.getAttribute('src')).toContain('data:image/png');
    http.verify();
  });
});
