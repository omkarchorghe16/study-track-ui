import { Component, computed, input, model } from '@angular/core';

export const PAGE_SIZE = 5;

/** The entries of one page; a page past the end shows the last one. */
export function pageOf<T>(list: readonly T[], page: number, size = PAGE_SIZE): T[] {
  const last = Math.max(0, Math.ceil(list.length / size) - 1);
  const at = Math.min(page, last) * size;
  return list.slice(at, at + size);
}

/** Previous and next arrows under a short list; hidden while everything fits on one page. */
@Component({
  selector: 'app-pager',
  template: `
    @if (pages() > 1) {
      <button
        type="button"
        class="btn btn-small"
        [attr.aria-label]="'Previous ' + label()"
        [disabled]="shown() === 0"
        (click)="page.set(shown() - 1)"
      >
        ‹
      </button>
      <span class="text-muted">{{ shown() + 1 }} / {{ pages() }}</span>
      <button
        type="button"
        class="btn btn-small"
        [attr.aria-label]="'Next ' + label()"
        [disabled]="shown() === pages() - 1"
        (click)="page.set(shown() + 1)"
      >
        ›
      </button>
    }
  `,
  styles: `
    :host {
      display: flex;
      justify-content: flex-end;
      align-items: center;
      gap: 8px;
      margin-top: 8px;
      font-size: var(--text-xs);
    }
  `,
})
export class PagerComponent {
  readonly total = input.required<number>();
  readonly page = model(0);
  readonly size = input(PAGE_SIZE);
  /** What is being paged, for the buttons' names. */
  readonly label = input.required<string>();

  protected readonly pages = computed(() => Math.ceil(this.total() / this.size()));
  protected readonly shown = computed(() => Math.min(this.page(), Math.max(0, this.pages() - 1)));
}
