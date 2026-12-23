import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { AiControls, AnswerReport, ContentQuestion, ContentSubtopic } from '../models/admin.models';
import { DraftUpdate } from '../models/catalog-draft.models';

const CATALOG_URL = '/api/v1/admin/catalog';
const AI_URL = '/api/v1/admin/ai';
const REPORTS_URL = '/api/v1/admin/reports';

/** Admin-only calls: catalog content, AI switches and reported answers. */
@Injectable({ providedIn: 'root' })
export class AdminService {
  private readonly http = inject(HttpClient);

  listContent(catalogTopicId: number): Observable<ContentSubtopic[]> {
    return this.http.get<ContentSubtopic[]>(`${CATALOG_URL}/topics/${catalogTopicId}/content`);
  }

  setSubtopicVisible(id: number, visible: boolean): Observable<void> {
    return this.http.patch<void>(`${CATALOG_URL}/subtopics/${id}`, { visible });
  }

  deleteSubtopic(id: number): Observable<void> {
    return this.http.delete<void>(`${CATALOG_URL}/subtopics/${id}`);
  }

  setQuestionVisible(id: number, visible: boolean): Observable<void> {
    return this.http.patch<void>(`${CATALOG_URL}/questions/${id}`, { visible });
  }

  updateQuestion(id: ContentQuestion['id'], update: DraftUpdate): Observable<void> {
    return this.http.put<void>(`${CATALOG_URL}/questions/${id}`, update);
  }

  deleteQuestion(id: number): Observable<void> {
    return this.http.delete<void>(`${CATALOG_URL}/questions/${id}`);
  }

  countDrafts(): Observable<{ drafts: number }> {
    return this.http.get<{ drafts: number }>(`${CATALOG_URL}/drafts/count`);
  }

  approveAllDrafts(): Observable<{ approved: number; addedToMyTopics: number }> {
    return this.http.post<{ approved: number; addedToMyTopics: number }>(`${CATALOG_URL}/drafts/approve-all`, null);
  }

  readAiControls(): Observable<AiControls> {
    return this.http.get<AiControls>(AI_URL);
  }

  setAiFeature(feature: string, enabled: boolean): Observable<void> {
    return this.http.put<void>(`${AI_URL}/features/${feature}`, { enabled });
  }

  setTopicAi(topicId: number, enabled: boolean): Observable<void> {
    return this.http.put<void>(`${AI_URL}/topics/${topicId}`, { enabled });
  }

  setDailyLimit(dailyLimit: number): Observable<void> {
    return this.http.put<void>(`${AI_URL}/daily-limit`, { dailyLimit });
  }

  listReports(): Observable<AnswerReport[]> {
    return this.http.get<AnswerReport[]>(REPORTS_URL);
  }

  resolveReport(id: number): Observable<void> {
    return this.http.post<void>(`${REPORTS_URL}/${id}/resolve`, null);
  }
}
