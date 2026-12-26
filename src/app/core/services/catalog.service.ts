import { SyncResult } from '../models/admin.models';
import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, forkJoin, map, of } from 'rxjs';
import {
  AdminCatalogTrack,
  CatalogImportResult,
  DocumentCheck,
  DocumentDuplicate,
  DocumentPreview,
  ImportedQuestion,
  SaveImportedResult,
  CatalogTopic,
  CatalogTrack,
  CatalogRole,
  AddedRole,
  RoleWriting,
  CatalogRoleSummary,
  CatalogSubtopic,
} from '../models/catalog.models';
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

  /** Every role in the database, approved or not. */
  listRoles(): Observable<CatalogRoleSummary[]> {
    return this.http.get<CatalogRoleSummary[]>(`${CATALOG_URL}/roles`);
  }

  /** Ids of the roles the current user is preparing for. */
  listPreferredRoles(): Observable<number[]> {
    return this.http.get<number[]>(`${CATALOG_URL}/preferred-roles`);
  }

  setPreferredRole(trackId: number, preferred: boolean): Observable<void> {
    const url = `${CATALOG_URL}/preferred-roles/${trackId}`;
    return preferred ? this.http.put<void>(url, null) : this.http.delete<void>(url);
  }

  /** Every track, the user's own roles first. Without those the catalog is still usable, so their failure is not one. */
  listTracksPreferredFirst(): Observable<{ tracks: CatalogTrack[]; preferred: number[] }> {
    return forkJoin([this.listTracks(), this.listPreferredRoles().pipe(catchError(() => of<number[]>([])))]).pipe(
      map(([tracks, preferred]) => ({
        tracks: [...tracks].sort((a, b) => Number(preferred.includes(b.id)) - Number(preferred.includes(a.id))),
        preferred,
      })),
    );
  }

  listTrackTopics(trackId: number): Observable<CatalogTopic[]> {
    return this.http.get<CatalogTopic[]>(`${CATALOG_URL}/tracks/${trackId}/topics`);
  }

  /** Copies the catalog topic and its whole subtopic tree into the user's topics. */
  /** Copies the catalog's new questions into the person's copy of the topic. */
  syncTopic(catalogTopicId: number): Observable<SyncResult> {
    return this.http.post<SyncResult>(`/api/v1/catalog/topics/${catalogTopicId}/sync`, null);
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

  /** Admin only: reads one part (from 0) of a Word document with AI. Saves nothing. */
  checkDocument(file: File): Observable<DocumentCheck> {
    const body = new FormData();
    body.append('file', file);
    return this.http.post<DocumentCheck>('/api/v1/admin/catalog/documents/preview/check', body);
  }

  /** `clearer` is the AI's wording of each question. Answers which questions of a file that was read are known already; stores the file only with `keep`. */
  recordPreview(
    fileName: string,
    hash: string,
    questions: string[],
    clearer: string[],
    keep: boolean,
  ): Observable<{ duplicates: DocumentDuplicate[] }> {
    return this.http.post<{ duplicates: DocumentDuplicate[] }>(
      '/api/v1/admin/catalog/documents/previewed',
      { fileName, hash, questions, clearer },
      { params: { keep } },
    );
  }

  /** Saves questions read from a document, to await approval. */
  saveImportedQuestions(questions: ImportedQuestion[]): Observable<SaveImportedResult> {
    return this.http.post<SaveImportedResult>('/api/v1/admin/catalog/documents/questions', { questions });
  }

  previewDocument(file: File, part: number): Observable<DocumentPreview> {
    const body = new FormData();
    body.append('file', file, file.name);
    return this.http.post<DocumentPreview>('/api/v1/admin/catalog/documents/preview', body, { params: { part } });
  }

  /** Admin only: every track and topic, hidden ones included. */
  listCatalogVisibility(): Observable<AdminCatalogTrack[]> {
    return this.http.get<AdminCatalogTrack[]>('/api/v1/admin/catalog/visibility');
  }

  /** Admin only: listed roles the catalog does not have yet. */
  listAvailableRoles(): Observable<CatalogRole[]> {
    return this.http.get<CatalogRole[]>('/api/v1/admin/catalog/roles');
  }

  /** Admin only: saves the roles, hidden and without topics. */
  addRoles(roles: CatalogRole[]): Observable<AddedRole[]> {
    return this.http.post<AddedRole[]>('/api/v1/admin/catalog/roles', { roles });
  }

  /** Admin only: what each role has saved and what is being written. */
  listWriting(): Observable<RoleWriting[]> {
    return this.http.get<RoleWriting[]>('/api/v1/admin/catalog/writing');
  }

  /** Admin only: the API writes what the role, or one topic of it, is missing, in the background. */
  startWriting(trackId: number, topicId?: number, topicsOnly?: boolean): Observable<void> {
    return this.http.post<void>('/api/v1/admin/catalog/writing', { trackId, topicId, topicsOnly });
  }

  stopWriting(trackId: number, topicId?: number): Observable<void> {
    const params: Record<string, number> = topicId === undefined ? {} : { topicId };
    return this.http.delete<void>(`/api/v1/admin/catalog/writing/${trackId}`, { params });
  }

  /** Admin only: roles the AI proposes for a question; nothing is saved. */
  suggestRoles(question: string): Observable<CatalogRole[]> {
    return this.http.post<CatalogRole[]>('/api/v1/admin/catalog/roles/suggestions', { question });
  }

  /** Admin only: renames a catalog topic, and your copy of it. */
  renameTopic(catalogTopicId: number, name: string): Observable<void> {
    return this.http.put<void>(`/api/v1/admin/catalog/topics/${catalogTopicId}`, { name });
  }

  /** Admin only: deletes a topic from the catalog; copies people have are kept. */
  deleteTopic(catalogTopicId: number): Observable<void> {
    return this.http.delete<void>(`/api/v1/admin/catalog/topics/${catalogTopicId}`);
  }

  /** Admin only: adds a subtopic to a catalog topic, visible at once. */
  addSubtopic(catalogTopicId: number, name: string): Observable<void> {
    return this.http.post<void>(`/api/v1/admin/catalog/topics/${catalogTopicId}/subtopics`, { name });
  }

  /** The approved subtopics of a catalog topic, as a tree. */
  listTopicSubtopics(catalogTopicId: number): Observable<CatalogSubtopic[]> {
    return this.http.get<CatalogSubtopic[]>(`${CATALOG_URL}/topics/${catalogTopicId}/subtopics`);
  }

  /** Admin only: adds a topic to a role, visible at once. */
  addTopic(trackId: number, name: string, description: string | null): Observable<void> {
    return this.http.post<void>(`/api/v1/admin/catalog/tracks/${trackId}/topics`, { name, description });
  }

  setTrackVisible(trackId: number, visible: boolean): Observable<void> {
    return this.http.patch<void>(`/api/v1/admin/catalog/tracks/${trackId}`, { visible });
  }

  setTopicVisible(catalogTopicId: number, visible: boolean): Observable<void> {
    return this.http.patch<void>(`/api/v1/admin/catalog/topics/${catalogTopicId}`, { visible });
  }
}
