import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { ItemProgress, NextItem, SubmittedAnswer } from '../models/item.models';
import { DueItems, ItemProgressUpdate, ResumePoint, ReviewOutcome, ReviewResult, SubtopicCompletion } from '../models/progress.models';

@Injectable({ providedIn: 'root' })
export class ProgressService {
  private readonly http = inject(HttpClient);

  updateItemProgress(itemId: number, update: ItemProgressUpdate): Observable<ItemProgress> {
    return this.http.patch<ItemProgress>(`/api/v1/items/${itemId}/progress`, update);
  }

  /** A multiple choice question sends the option picked; any other says whether the user got it right. */
  submitAnswer(itemId: number, answer: { correct?: boolean; chosenOption?: number }): Observable<SubmittedAnswer> {
    return this.http.post<SubmittedAnswer>(`/api/v1/items/${itemId}/answers`, answer);
  }

  findNextItem(topicId: number, subtopicId: number | null, multipleChoice: boolean): Observable<NextItem> {
    let params = new HttpParams().set('multipleChoice', multipleChoice);
    if (subtopicId !== null) {
      params = params.set('subtopicId', subtopicId);
    }
    return this.http.get<NextItem>(`/api/v1/topics/${topicId}/items/next`, { params });
  }

  setSubtopicCompleted(subtopicId: number, completed: boolean): Observable<SubtopicCompletion> {
    const url = `/api/v1/subtopics/${subtopicId}/complete`;
    return completed ? this.http.post<SubtopicCompletion>(url, null) : this.http.delete<SubtopicCompletion>(url);
  }

  recordReview(itemId: number, result: ReviewResult): Observable<ReviewOutcome> {
    return this.http.post<ReviewOutcome>('/api/v1/reviews', { itemId, result });
  }

  listDueItems(topicId: number, limit = 100): Observable<DueItems> {
    const params = new HttpParams().set('topicId', topicId).set('limit', limit);
    return this.http.get<DueItems>('/api/v1/reviews/due', { params });
  }

  /** The topic's resume point, or the most recent topic's without one; null when nothing was opened. */
  getResumePoint(topicId?: number): Observable<ResumePoint | null> {
    const params = topicId === undefined ? undefined : new HttpParams().set('topicId', topicId);
    return this.http
      .get<ResumePoint>('/api/v1/sessions/resume', { params, observe: 'response' })
      .pipe(map((response) => (response.status === 204 ? null : response.body)));
  }

  saveResumePoint(topicId: number, subtopicId: number | null, itemId: number | null): Observable<ResumePoint> {
    return this.http.put<ResumePoint>('/api/v1/sessions', { topicId, subtopicId, itemId });
  }
}
