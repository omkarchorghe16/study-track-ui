import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApproveResponse, CandidateSelectionRequest, ImportCandidate, ImportJob } from '../models/import.models';

const IMPORTS_URL = '/api/v1/imports';

@Injectable({ providedIn: 'root' })
export class ImportsService {
  private readonly http = inject(HttpClient);

  listImports(limit = 10): Observable<ImportJob[]> {
    return this.http.get<ImportJob[]>(IMPORTS_URL, { params: new HttpParams().set('limit', limit) });
  }

  getImport(importId: number): Observable<ImportJob> {
    return this.http.get<ImportJob>(`${IMPORTS_URL}/${importId}`);
  }

  listCandidates(importId: number): Observable<ImportCandidate[]> {
    return this.http.get<ImportCandidate[]>(`${IMPORTS_URL}/${importId}/candidates`);
  }

  /** Saves questions an older import left unsaved; new imports save everything themselves. */
  approveCandidates(importId: number, request: CandidateSelectionRequest): Observable<ApproveResponse> {
    return this.http.post<ApproveResponse>(`${IMPORTS_URL}/${importId}/approve`, request);
  }
}
