import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { BankImportResult, QuestionDraft, SubtopicCoverage, ExtractResult, PreviewRow } from '../models/catalog-draft.models';

const ADMIN_URL = '/api/v1/admin/catalog';

@Injectable({ providedIn: 'root' })
export class CatalogDraftsService {
  private readonly http = inject(HttpClient);

  listCoverage(catalogTopicId: number): Observable<SubtopicCoverage[]> {
    return this.http.get<SubtopicCoverage[]>(`${ADMIN_URL}/topics/${catalogTopicId}/coverage`);
  }

  /** What importing these would do; saves nothing. */
  previewQuestions(questions: unknown[]): Observable<PreviewRow[]> {
    return this.http.post<PreviewRow[]>(`${ADMIN_URL}/questions/preview`, questions);
  }

  /** Has the AI read the questions in one part (from 0) of a document; saves nothing. */
  extractQuestions(catalogTopicId: number, file: File, part: number): Observable<ExtractResult> {
    const form = new FormData();
    form.append('file', file);
    return this.http.post<ExtractResult>(`${ADMIN_URL}/topics/${catalogTopicId}/questions/extract`, form, { params: { part } });
  }

  /** Adds the subtopics the AI finds missing; returns their names. */
  addMissingSubtopics(catalogTopicId: number): Observable<string[]> {
    return this.http.post<string[]>(`${ADMIN_URL}/topics/${catalogTopicId}/subtopics/missing`, null);
  }

  /** Asks the AI for new questions, at most `count` (20) or 10 to 20; can take a minute when the provider limits the rate. */
  generateDrafts(catalogSubtopicId: number, count?: number): Observable<QuestionDraft[]> {
    const params: Record<string, number> = count ? { count } : {};
    return this.http.post<QuestionDraft[]>(`${ADMIN_URL}/subtopics/${catalogSubtopicId}/drafts`, null, { params });
  }

  /** A prompt asking an AI chat for the topic's missing questions; empty when every subtopic has enough. */
  getImportPrompt(catalogTopicId: number): Observable<{ prompt: string; subtopics: number }> {
    return this.http.get<{ prompt: string; subtopics: number }>(`${ADMIN_URL}/topics/${catalogTopicId}/import-prompt`);
  }

  importQuestions(questions: unknown[]): Observable<BankImportResult> {
    return this.http.post<BankImportResult>(`${ADMIN_URL}/questions/import`, questions);
  }
}
