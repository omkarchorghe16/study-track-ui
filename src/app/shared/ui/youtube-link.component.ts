import { Component, computed, input } from '@angular/core';

const LONGEST_QUERY = 200;

/** The YouTube results page for the words; a very long question is searched by its start. */
export function youtubeSearchUrl(query: string): string {
  const words = query.replace(/\s+/g, ' ').trim().slice(0, LONGEST_QUERY);
  return `https://www.youtube.com/results?${new URLSearchParams({ search_query: words })}`;
}

/** A small YouTube icon that opens a video search for `query` in a new tab. */
@Component({
  selector: 'app-youtube-link',
  template: `
    <a
      class="icon-btn"
      [href]="url()"
      target="_blank"
      rel="noopener noreferrer"
      title="Search YouTube"
      [attr.aria-label]="'Search YouTube for ' + query() + ' (opens in a new tab)'"
    >
      <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" fill-rule="evenodd" aria-hidden="true" focusable="false">
        <path d="M5 5h14a4 4 0 0 1 4 4v6a4 4 0 0 1-4 4H5a4 4 0 0 1-4-4V9a4 4 0 0 1 4-4zm5 3.8v6.4l5.5-3.2z" />
      </svg>
    </a>
  `,
  styles: `
    :host {
      flex: none;
    }
  `,
})
export class YoutubeLinkComponent {
  readonly query = input.required<string>();
  protected readonly url = computed(() => youtubeSearchUrl(this.query()));
}
