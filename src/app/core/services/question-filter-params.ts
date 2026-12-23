import { HttpParams } from '@angular/common/http';
import { QuestionFilter } from '../models/item.models';

export function withFilter(params: HttpParams, filter: QuestionFilter): HttpParams {
  let narrowed = params;
  if (filter.difficulty) {
    narrowed = narrowed.set('difficulty', filter.difficulty);
  }
  if (filter.kind) {
    narrowed = narrowed.set('kind', filter.kind);
  }
  return narrowed;
}
