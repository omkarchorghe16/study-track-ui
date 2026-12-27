import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, ReplaySubject } from 'rxjs';
import { LessonStatus } from '../models/lesson.models';

/**
 * The AI's explanation of a topic (`subtopicId` null) or subtopic, to study before the questions. It is saved on the
 * server for all users, and the AI is asked only by `startLesson` when none is saved.
 */
@Injectable({ providedIn: 'root' })
export class LessonsService {
  private readonly http = inject(HttpClient);

  /** The saved lesson, if any, and whether one is being written. Never calls the AI. */
  getLesson(topicId: number, subtopicId: number | null): Observable<LessonStatus> {
    return this.http.get<LessonStatus>(`/api/v1/topics/${topicId}/lesson`, { params: subtopicParams(subtopicId) });
  }

  /**
   * Has the server write the lesson in the background, unless one is saved. `rewrite`, admin only, replaces a saved one.
   * Sent at once, and not cancelled when the page that asked is left.
   */
  startLesson(topicId: number, subtopicId: number | null, rewrite = false): Observable<LessonStatus> {
    const params = subtopicParams(subtopicId);
    const started = new ReplaySubject<LessonStatus>(1);
    this.http
      .post<LessonStatus>(`/api/v1/topics/${topicId}/lesson`, null, { params: rewrite ? params.set('rewrite', true) : params })
      .subscribe(started);
    return started.asObservable();
  }
}

function subtopicParams(subtopicId: number | null): HttpParams {
  return subtopicId === null ? new HttpParams() : new HttpParams().set('subtopicId', subtopicId);
}
