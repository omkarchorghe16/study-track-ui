import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { PracticeAttempt, PracticeResult, StartPracticeRequest } from '../models/practice.models';

const PRACTICE_URL = '/api/v1/practice';

@Injectable({ providedIn: 'root' })
export class PracticeService {
  private readonly http = inject(HttpClient);

  startAttempt(request: StartPracticeRequest): Observable<PracticeAttempt> {
    return this.http.post<PracticeAttempt>(PRACTICE_URL, request);
  }

  /** The latest tests, newest first. */
  listAttempts(): Observable<PracticeAttempt[]> {
    return this.http.get<PracticeAttempt[]>(PRACTICE_URL);
  }

  getAttempt(attemptId: number): Observable<PracticeAttempt> {
    return this.http.get<PracticeAttempt>(`${PRACTICE_URL}/${attemptId}`);
  }

  markAnswer(attemptId: number, itemId: number, result: PracticeResult): Observable<PracticeAttempt> {
    return this.http.put<PracticeAttempt>(`${PRACTICE_URL}/${attemptId}/answers/${itemId}`, { result });
  }

  finishAttempt(attemptId: number): Observable<PracticeAttempt> {
    return this.http.post<PracticeAttempt>(`${PRACTICE_URL}/${attemptId}/finish`, null);
  }
}
