import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Subtopic, SubtopicNode } from '../models/subtopic.models';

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
}
