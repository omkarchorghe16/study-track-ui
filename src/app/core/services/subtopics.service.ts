import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { CreateSubtopicRequest, MoveSubtopicRequest, ReplaceSubtopicRequest, Subtopic, SubtopicNode } from '../models/subtopic.models';

const SUBTOPICS_URL = '/api/v1/subtopics';

@Injectable({ providedIn: 'root' })
export class SubtopicsService {
  private readonly http = inject(HttpClient);

  listSubtopicTree(topicId: number): Observable<SubtopicNode[]> {
    return this.http.get<SubtopicNode[]>(`/api/v1/topics/${topicId}/subtopics`);
  }

  getSubtopic(subtopicId: number): Observable<Subtopic> {
    return this.http.get<Subtopic>(`${SUBTOPICS_URL}/${subtopicId}`);
  }

  createSubtopic(request: CreateSubtopicRequest): Observable<Subtopic> {
    return this.http.post<Subtopic>(SUBTOPICS_URL, request);
  }

  replaceSubtopic(subtopicId: number, request: ReplaceSubtopicRequest): Observable<Subtopic> {
    return this.http.put<Subtopic>(`${SUBTOPICS_URL}/${subtopicId}`, request);
  }

  moveSubtopic(subtopicId: number, request: MoveSubtopicRequest): Observable<Subtopic> {
    return this.http.patch<Subtopic>(`${SUBTOPICS_URL}/${subtopicId}/move`, request);
  }

  deleteSubtopic(subtopicId: number): Observable<void> {
    return this.http.delete<void>(`${SUBTOPICS_URL}/${subtopicId}`);
  }
}
