import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Topic, TopicRequest } from '../models/topic.models';

const TOPICS_URL = '/api/v1/topics';

@Injectable({ providedIn: 'root' })
export class TopicsService {
  private readonly http = inject(HttpClient);

  listTopics(): Observable<Topic[]> {
    return this.http.get<Topic[]>(TOPICS_URL);
  }

  getTopic(topicId: number): Observable<Topic> {
    return this.http.get<Topic>(`${TOPICS_URL}/${topicId}`);
  }

  createTopic(request: TopicRequest): Observable<Topic> {
    return this.http.post<Topic>(TOPICS_URL, request);
  }

  replaceTopic(topicId: number, request: TopicRequest): Observable<Topic> {
    return this.http.put<Topic>(`${TOPICS_URL}/${topicId}`, request);
  }

  /** Takes a topic out of my list, or puts it back. Its progress is kept. */
  setRemoved(topicId: number, removed: boolean): Observable<Topic> {
    return this.http.post<Topic>(`${TOPICS_URL}/${topicId}/${removed ? 'remove' : 'restore'}`, null);
  }

  deleteTopic(topicId: number): Observable<void> {
    return this.http.delete<void>(`${TOPICS_URL}/${topicId}`);
  }
}
