import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, of, throwError } from 'rxjs';
import { Lesson } from '../models/lesson.models';

/**
 * The AI's explanation of a topic (`subtopicId` null) or subtopic, to study before the questions. It is saved on the
 * server for all users, and the AI is asked only by `findOrCreateLesson` when none is saved.
 */
@Injectable({ providedIn: 'root' })
export class LessonsService {
  private readonly http = inject(HttpClient);

  /** The saved lesson, or null when none is saved yet. Never calls the AI. */
  getLesson(topicId: number, subtopicId: number | null): Observable<Lesson | null> {
    return this.http
      .get<Lesson>(`/api/v1/topics/${topicId}/lesson`, { params: subtopicParams(subtopicId) })
      .pipe(
        catchError((error: unknown) => (error instanceof HttpErrorResponse && error.status === 404 ? of(null) : throwError(() => error))),
      );
  }

  /** The saved lesson or a new one written by the AI (up to a minute). `rewrite`, admin only, replaces a saved one. */
  findOrCreateLesson(topicId: number, subtopicId: number | null, rewrite = false): Observable<Lesson> {
    const params = subtopicParams(subtopicId);
    return this.http.post<Lesson>(`/api/v1/topics/${topicId}/lesson`, null, { params: rewrite ? params.set('rewrite', true) : params });
  }
}

function subtopicParams(subtopicId: number | null): HttpParams {
  return subtopicId === null ? new HttpParams() : new HttpParams().set('subtopicId', subtopicId);
}
