import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Note, NoteDraft } from '../models/note.models';

const NOTES_URL = '/api/v1/notes';

/** The user's own short notes and to-dos; notes kept on a question are read by `ItemsService`. */
@Injectable({ providedIn: 'root' })
export class NotesService {
  private readonly http = inject(HttpClient);

  listNotes(): Observable<Note[]> {
    return this.http.get<Note[]>(NOTES_URL);
  }

  createNote(note: NoteDraft): Observable<Note> {
    return this.http.post<Note>(NOTES_URL, note);
  }

  updateNote(id: number, note: NoteDraft): Observable<Note> {
    return this.http.put<Note>(`${NOTES_URL}/${id}`, note);
  }

  deleteNote(id: number): Observable<void> {
    return this.http.delete<void>(`${NOTES_URL}/${id}`);
  }
}
