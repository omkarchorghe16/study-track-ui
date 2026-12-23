import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { DraftUpdate, QuestionDraft, SubtopicCoverage } from '../models/catalog-draft.models';

const ADMIN_URL = '/api/v1/admin/catalog';

@Injectable({ providedIn: 'root' })
export class CatalogDraftsService {
  private readonly http = inject(HttpClient);

  listCoverage(catalogTopicId: number): Observable<SubtopicCoverage[]> {
    return this.http.get<SubtopicCoverage[]>(`${ADMIN_URL}/topics/${catalogTopicId}/coverage`);
  }

  /** Asks the AI for three questions; can take a minute when the provider limits the rate. */
  generateDrafts(catalogSubtopicId: number): Observable<QuestionDraft[]> {
    return this.http.post<QuestionDraft[]>(`${ADMIN_URL}/subtopics/${catalogSubtopicId}/drafts`, null);
  }

  listDrafts(catalogTopicId: number): Observable<QuestionDraft[]> {
    return this.http.get<QuestionDraft[]>(`${ADMIN_URL}/topics/${catalogTopicId}/drafts`);
  }

  updateDraft(id: number, update: DraftUpdate): Observable<void> {
    return this.http.put<void>(`${ADMIN_URL}/drafts/${id}`, update);
  }

  deleteDraft(id: number): Observable<void> {
    return this.http.delete<void>(`${ADMIN_URL}/drafts/${id}`);
  }

  approveDrafts(ids: number[]): Observable<{ approved: number; addedToMyTopics: number }> {
    return this.http.post<{ approved: number; addedToMyTopics: number }>(`${ADMIN_URL}/drafts/approve`, { ids });
  }
}
