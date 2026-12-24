import { SyncResult } from '../models/admin.models';
import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { AdminCatalogTrack, CatalogImportResult, CatalogTopic, CatalogTrack, RoleSuggestion } from '../models/catalog.models';
import { Topic } from '../models/topic.models';

const CATALOG_URL = '/api/v1/catalog';

/** Sample catalog CSV (track, topic, subtopic_path); used as a download link. */
export const CATALOG_TEMPLATE_URL = `${CATALOG_URL}/template.csv`;

@Injectable({ providedIn: 'root' })
export class CatalogService {
  private readonly http = inject(HttpClient);

  listTracks(): Observable<CatalogTrack[]> {
    return this.http.get<CatalogTrack[]>(`${CATALOG_URL}/tracks`);
  }

  listTrackTopics(trackId: number): Observable<CatalogTopic[]> {
    return this.http.get<CatalogTopic[]>(`${CATALOG_URL}/tracks/${trackId}/topics`);
  }

  /** Copies the catalog topic and its whole subtopic tree into the user's topics. */
  /** Copies the catalog's new questions into the person's copy of the topic. */
  syncTopic(catalogTopicId: number): Observable<SyncResult> {
    return this.http.post<SyncResult>(`/api/v1/catalog/topics/${catalogTopicId}/sync`, null);
  }

  syncAll(): Observable<SyncResult> {
    return this.http.post<SyncResult>('/api/v1/catalog/sync', null);
  }

  enrollInTopic(catalogTopicId: number): Observable<Topic> {
    return this.http.post<Topic>(`${CATALOG_URL}/topics/${catalogTopicId}/enroll`, null);
  }

  /** Admin only: uploads a catalog CSV as multipart `file`; the API adds what is missing. */
  importCatalogCsv(file: File): Observable<CatalogImportResult> {
    const body = new FormData();
    body.append('file', file, file.name);
    return this.http.post<CatalogImportResult>('/api/v1/admin/catalog/import', body);
  }

  /** Admin only: every track and topic, hidden ones included. */
  listCatalogVisibility(): Observable<AdminCatalogTrack[]> {
    return this.http.get<AdminCatalogTrack[]>('/api/v1/admin/catalog/visibility');
  }

  /** Admin only: asks the AI for roles the catalog does not have. */
  suggestRoles(): Observable<RoleSuggestion[]> {
    return this.http.post<RoleSuggestion[]>('/api/v1/admin/catalog/roles/suggestions', null);
  }

  /** Admin only: the AI writes the role's topics and subtopics; it stays hidden until approved. Can take a minute. */
  addRole(role: RoleSuggestion): Observable<void> {
    return this.http.post<void>('/api/v1/admin/catalog/roles', role);
  }

  setTrackVisible(trackId: number, visible: boolean): Observable<void> {
    return this.http.patch<void>(`/api/v1/admin/catalog/tracks/${trackId}`, { visible });
  }

  setTopicVisible(catalogTopicId: number, visible: boolean): Observable<void> {
    return this.http.patch<void>(`/api/v1/admin/catalog/topics/${catalogTopicId}`, { visible });
  }
}
