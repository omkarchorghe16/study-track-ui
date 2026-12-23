import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { StatsOverview, StudyGoal, WeakArea } from '../models/stats.models';

@Injectable({ providedIn: 'root' })
export class StatsService {
  private readonly http = inject(HttpClient);

  getOverview(): Observable<StatsOverview> {
    return this.http.get<StatsOverview>('/api/v1/stats/overview');
  }

  listWeakAreas(): Observable<WeakArea[]> {
    return this.http.get<WeakArea[]>('/api/v1/stats/weak-areas');
  }

  /** null when no goal is set. */
  getStudyGoal(): Observable<StudyGoal | null> {
    return this.http.get<StudyGoal>('/api/v1/study-goal', { observe: 'response' })
      .pipe(map((response) => response.status === 204 ? null : response.body));
  }

  setStudyGoal(targetDate: string): Observable<StudyGoal> {
    return this.http.put<StudyGoal>('/api/v1/study-goal', { targetDate });
  }

  deleteStudyGoal(): Observable<void> {
    return this.http.delete<void>('/api/v1/study-goal');
  }
}
