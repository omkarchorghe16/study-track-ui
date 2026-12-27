import { QuestionFilter } from '../models/item.models';
import { withFilter } from './question-filter-params';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { DuplicateCheckRequest, DuplicateItem, ItemFilters, ItemPage, ItemRequest, SavedPage, StudyItem } from '../models/item.models';

const ITEMS_URL = '/api/v1/items';

@Injectable({ providedIn: 'root' })
export class ItemsService {
  private readonly http = inject(HttpClient);

  /** The subtopic's items; with `includeSubtopics` also those of all its subtopics, easy first, then medium and hard. */
  listSubtopicItems(subtopicId: number, filters: ItemFilters = {}, includeSubtopics = false): Observable<ItemPage> {
    const params = filterParams(filters).set('includeSubtopics', includeSubtopics);
    return this.http.get<ItemPage>(`/api/v1/subtopics/${subtopicId}/items`, { params });
  }

  /** Items of every subtopic of the topic, easy first, then medium and hard. */
  listTopicItems(topicId: number, filters: ItemFilters = {}): Observable<ItemPage> {
    return this.http.get<ItemPage>(`/api/v1/topics/${topicId}/items`, { params: filterParams(filters) });
  }

  /** The topic's subtopics that hold a question `listTopicItems` finds with the same search and filters. */
  findMatchingSubtopicIds(topicId: number, filters: ItemFilters): Observable<number[]> {
    const params = filterParams(filters).delete('page').delete('size');
    return this.http.get<number[]>(`/api/v1/topics/${topicId}/items/subtopic-ids`, { params });
  }

  /** Bookmarked questions and those with notes. */
  /** One page of the items that have notes, by topic and subtopic. */
  listNotedItems(page = 0, size = 100): Observable<SavedPage> {
    return this.http.get<SavedPage>(`${ITEMS_URL}/notes`, { params: new HttpParams().set('page', page).set('size', size) });
  }

  listSavedItems(page = 0, filter: QuestionFilter = {}): Observable<SavedPage> {
    return this.http.get<SavedPage>(`${ITEMS_URL}/saved`, { params: withFilter(new HttpParams().set('page', page), filter) });
  }

  getItem(itemId: number): Observable<StudyItem> {
    return this.http.get<StudyItem>(`${ITEMS_URL}/${itemId}`);
  }

  /** AI feedback on a typed answer; a suggestion, the learner still marks it. */
  gradeAnswer(itemId: number, answer: string): Observable<{ result: 'CORRECT' | 'PARTLY' | 'WRONG'; feedback: string }> {
    return this.http.post<{ result: 'CORRECT' | 'PARTLY' | 'WRONG'; feedback: string }>(`${ITEMS_URL}/${itemId}/grade`, { answer });
  }

  reportAnswer(itemId: number, note: string): Observable<void> {
    return this.http.post<void>(`${ITEMS_URL}/${itemId}/reports`, { note });
  }

  createItem(request: ItemRequest): Observable<StudyItem> {
    return this.http.post<StudyItem>(ITEMS_URL, request);
  }

  replaceItem(itemId: number, request: ItemRequest): Observable<StudyItem> {
    return this.http.put<StudyItem>(`${ITEMS_URL}/${itemId}`, request);
  }

  deleteItem(itemId: number): Observable<void> {
    return this.http.delete<void>(`${ITEMS_URL}/${itemId}`);
  }

  /** Items of the topic with the same question (or title, without a question). Nothing is saved. */
  findDuplicateItems(request: DuplicateCheckRequest): Observable<DuplicateItem[]> {
    return this.http.post<DuplicateItem[]>(`${ITEMS_URL}/duplicate-check`, request);
  }
}

function filterParams(filters: ItemFilters): HttpParams {
  let params = new HttpParams().set('page', filters.page ?? 0).set('size', filters.size ?? 20);
  if (filters.status) {
    params = params.set('status', filters.status);
  }
  if (filters.difficulty) {
    params = params.set('difficulty', filters.difficulty);
  }
  if (filters.search?.trim()) {
    params = params.set('search', filters.search.trim());
  }
  if (filters.multipleChoice !== undefined) {
    params = params.set('multipleChoice', filters.multipleChoice);
  }
  return params;
}
