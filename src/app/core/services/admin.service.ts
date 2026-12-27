import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import {
  AiControls,
  AiPrompt,
  AnswerReport,
  ContentSubtopic,
  FoundQuestions,
  PendingQuestions,
  PendingSubtopic,
  SubtopicRow,
} from '../models/admin.models';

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

  /** One page of the questions that have every word typed, in any order. */
  searchQuestions(search: string, page: number, size: number): Observable<FoundQuestions> {
    return this.http.get<FoundQuestions>(`${CATALOG_URL}/questions`, { params: { search, page, size } });
  }

  /** Every subtopic of the catalog, by role and topic. */
  listSubtopics(): Observable<SubtopicRow[]> {
    return this.http.get<SubtopicRow[]>(`${CATALOG_URL}/subtopics`);
  }

  /** Every subtopic waiting for approval, whatever its role and topic. */
  listPendingSubtopics(): Observable<PendingSubtopic[]> {
    return this.http.get<PendingSubtopic[]>('/api/v1/admin/catalog/subtopics/pending');
  }

  approveSubtopics(ids: number[]): Observable<void> {
    return this.http.post<void>('/api/v1/admin/catalog/subtopics/approve', { ids });
  }

  approveTracks(ids: number[]): Observable<void> {
    return this.http.post<void>(`${CATALOG_URL}/tracks/approve`, { ids });
  }

  approveTopics(ids: number[]): Observable<void> {
    return this.http.post<void>(`${CATALOG_URL}/topics/approve`, { ids });
  }

  /** Every question waiting for approval, by subtopic. */
  listPendingQuestions(): Observable<PendingQuestions[]> {
    return this.http.get<PendingQuestions[]>(`${CATALOG_URL}/drafts/pending`);
  }

  approveQuestions(ids: number[]): Observable<unknown> {
    return this.http.post(`${CATALOG_URL}/drafts/approve`, { ids });
  }

  deleteQuestion(id: number): Observable<void> {
    return this.http.delete<void>(`${CATALOG_URL}/questions/${id}`);
  }

  setSubtopicVisible(id: number, visible: boolean): Observable<void> {
    return this.http.patch<void>(`${CATALOG_URL}/subtopics/${id}`, { visible });
  }

  deleteSubtopic(id: number): Observable<void> {
    return this.http.delete<void>(`${CATALOG_URL}/subtopics/${id}`);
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

  listAiPrompts(): Observable<AiPrompt[]> {
    return this.http.get<AiPrompt[]>(`${AI_URL}/prompts`);
  }

  updateAiPrompt(key: string, content: string): Observable<AiPrompt> {
    return this.http.put<AiPrompt>(`${AI_URL}/prompts/${key}`, { content });
  }

  listReports(): Observable<AnswerReport[]> {
    return this.http.get<AnswerReport[]>(REPORTS_URL);
  }

  resolveReport(id: number): Observable<void> {
    return this.http.post<void>(`${REPORTS_URL}/${id}/resolve`, null);
  }
}
