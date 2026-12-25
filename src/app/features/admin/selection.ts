import { signal } from '@angular/core';

/** The ids ticked in a list that waits for approval. */
export function createSelection() {
  const ids = signal<ReadonlySet<number>>(new Set());
  return {
    ids: ids.asReadonly(),
    toggle(id: number): void {
      const next = new Set(ids());
      if (!next.delete(id)) {
        next.add(id);
      }
      ids.set(next);
    },
    set(next: readonly number[]): void {
      ids.set(new Set(next));
    },
  };
}
