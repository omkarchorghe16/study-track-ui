import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { DocumentView, StoredDocument } from '../models/document.models';

const DOCUMENTS_URL = '/api/v1/documents';

/** The original file, for a link: a PDF opens in the browser, `download` saves any file. */
export function documentFileUrl(id: number, download = false): string {
  return `${DOCUMENTS_URL}/${id}/file${download ? '?download=true' : ''}`;
}

@Injectable({ providedIn: 'root' })
export class DocumentsService {
  private readonly http = inject(HttpClient);

  listDocuments(): Observable<StoredDocument[]> {
    return this.http.get<StoredDocument[]>(DOCUMENTS_URL);
  }

  uploadDocument(file: File): Observable<StoredDocument> {
    const body = new FormData();
    body.append('file', file, file.name);
    return this.http.post<StoredDocument>(DOCUMENTS_URL, body);
  }

  /** Files every document under a role and topic, and returns them all. */
  rearrange(): Observable<StoredDocument[]> {
    return this.http.post<StoredDocument[]>(`${DOCUMENTS_URL}/rearrange`, null);
  }

  viewDocument(id: number): Observable<DocumentView> {
    return this.http.get<DocumentView>(`${DOCUMENTS_URL}/${id}`);
  }

  /** The original file's bytes, to draw a Word file on the page. */
  readFile(id: number): Observable<Blob> {
    return this.http.get(documentFileUrl(id), { responseType: 'blob' });
  }

  deleteDocument(id: number): Observable<void> {
    return this.http.delete<void>(`${DOCUMENTS_URL}/${id}`);
  }
}
