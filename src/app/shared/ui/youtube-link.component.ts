import { Component, computed, input } from '@angular/core';

const LONGEST_QUERY = 200;

/** The YouTube results page for the words; a very long question is searched by its start. */
export function youtubeSearchUrl(query: string): string {
  const words = query.replace(/\s+/g, ' ').trim().slice(0, LONGEST_QUERY);
  return `https://www.youtube.com/results?${new URLSearchParams({ search_query: words })}`;
}

/** The YouTube logo, in its own colours, as a small icon that opens a video search for `query` in a new tab. */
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
      <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false">
        <path
          class="logo"
          d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814z"
        />
        <path class="play" d="M9.545 15.568V8.432L15.818 12z" />
      </svg>
    </a>
  `,
  styles: `
    :host {
      flex: none;
    }
    .logo {
      fill: var(--youtube);
    }
    .play {
      fill: var(--on-youtube);
    }
  `,
})
export class YoutubeLinkComponent {
  readonly query = input.required<string>();
  protected readonly url = computed(() => youtubeSearchUrl(this.query()));
}
