import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { QuestionWriterService } from './question-writer.service';

describe('writing a chosen number of questions', () => {
  it('asks 20 at a time, only for what is left, and ends when nothing new comes', () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    const writer = TestBed.inject(QuestionWriterService);
    const http = TestBed.inject(HttpTestingController);
    const next = (count: number) => http.expectOne(`/api/v1/admin/catalog/subtopics/7/drafts?count=${count}`);

    writer.startCounted('HashMap', { catalogSubtopicId: 7, path: 'HashMap' }, 50);
    next(20).flush(new Array(20).fill({}));
    next(20).flush(new Array(18).fill({}));
    expect(writer.job()?.added).toBe(38);
    next(12).flush([]);

    expect(writer.job()).toBeNull();
    http.verify();
  });
});
