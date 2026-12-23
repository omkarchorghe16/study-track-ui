import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Discussion, DiscussionSubject } from '../models/discussion.models';

const DISCUSSIONS_URL = '/api/v1/discussions';

@Injectable({ providedIn: 'root' })
export class DiscussionsService {
  private readonly http = inject(HttpClient);

  readDiscussion(subject: DiscussionSubject): Observable<Discussion> {
    return this.http.get<Discussion>(DISCUSSIONS_URL, { params: new HttpParams({ fromObject: { ...subject } }) });
  }

  /** Returns the whole discussion with the AI's reply; this can take some seconds. */
  sendMessage(subject: DiscussionSubject, message: string): Observable<Discussion> {
    return this.http.post<Discussion>(DISCUSSIONS_URL, { ...subject, message });
  }

  saveReplyToNotes(messageId: number): Observable<void> {
    return this.http.post<void>(`${DISCUSSIONS_URL}/messages/${messageId}/notes`, null);
  }
}
