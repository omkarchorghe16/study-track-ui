import { QuestionFilter } from '../models/item.models';
import { withFilter } from './question-filter-params';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { SearchPage } from '../models/search.models';

@Injectable({ providedIn: 'root' })
export class SearchService {
  private readonly http = inject(HttpClient);

  /** Items matching every word of `query` (as word prefixes), best match first. */
  searchItems(query: string, topicId: number | null, page = 0, size = 20, filter: QuestionFilter = {}): Observable<SearchPage> {
    let params = new HttpParams().set('q', query).set('page', page).set('size', size);
    if (topicId !== null) {
      params = params.set('topicId', topicId);
    }
    return this.http.get<SearchPage>('/api/v1/items/search', { params: withFilter(params, filter) });
  }
}
