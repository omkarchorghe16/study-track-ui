import { Component, DestroyRef, computed, inject, input } from '@angular/core';
import { READING_SPEEDS, SpeechService } from '../../core/services/speech.service';

/**
 * Reads a part of the page aloud and highlights the words as they are spoken. While it reads, the button pauses and
 * resumes, with the speed and Stop beside it, and they stay in view as the page scrolls. Not shown where the browser
 * cannot speak. The reading ends when the button leaves the page.
 */
@Component({
  selector: 'app-listen-button',
  host: { '[class.active]': 'active()' },
  template: `
    @if (speechService.supported) {
      <button #main type="button" class="btn btn-small" [attr.aria-label]="label() + what()" [title]="action()" (click)="press()">
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path [attr.d]="icon()" /></svg>
        @if (!iconOnly()) {
          {{ action() }}
        }
      </button>
      @if (active()) {
        <select aria-label="Reading speed" (change)="speechService.setSpeed(+$any($event.target).value)">
          @for (speed of speeds; track speed) {
            <option [value]="speed" [selected]="speed === speechService.speed()">{{ speed }}×</option>
          }
        </select>
        <button
          type="button"
          class="btn btn-small"
          [attr.aria-label]="'Stop listening to ' + what()"
          title="Stop"
          (click)="speechService.stop(); main.focus()"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M7 7h10v10H7z" /></svg>
          @if (!iconOnly()) {
            Stop
          }
        </button>
      }
    }
  `,
  styles: `
    :host {
      display: inline-flex;
      flex: none;
      gap: var(--space-1);
    }
    :host(.active) {
      position: sticky;
      top: var(--sticky-top);
      z-index: 2;
      border-radius: var(--radius-sm);
      background: var(--panel);
    }
    svg {
      width: 17px;
      height: 17px;
      fill: none;
      stroke: currentcolor;
      stroke-width: 2;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    :host(.active) svg {
      color: var(--accent);
    }
    select {
      padding: 0 var(--space-1);
      border: 1px solid var(--border);
      border-radius: var(--radius-sm);
      background: var(--panel-raised);
      color: var(--text);
      font-size: var(--text-sm);
    }
  `,
})
export class ListenButtonComponent {
  protected readonly speechService = inject(SpeechService);
  protected readonly speeds = READING_SPEEDS;

  /** The element whose words are read. */
  readonly source = input.required<Element>();
  /** What it holds, for the button's label: "the answer". */
  readonly what = input.required<string>();
  /** Without words, for a row with little room. */
  readonly iconOnly = input(false);

  /** Being read or paused. */
  protected readonly active = computed(() => this.speechService.source() === this.source());
  protected readonly action = computed((): 'Listen' | 'Pause' | 'Resume' =>
    !this.active() ? 'Listen' : this.speechService.paused() ? 'Resume' : 'Pause',
  );
  protected readonly label = computed(() => (this.active() ? `${this.action()} reading ` : 'Listen to '));
  protected readonly icon = computed(
    () =>
      ({
        Listen: 'M11 5 6 9H3v6h3l5 4zM15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13',
        Pause: 'M9 6v12M15 6v12',
        Resume: 'M8 5v14l11-7z',
      })[this.action()],
  );

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      if (this.active()) {
        this.speechService.stop();
      }
    });
  }

  protected press(): void {
    if (!this.active()) {
      this.speechService.read(this.source());
    } else if (this.speechService.paused()) {
      this.speechService.resume();
    } else {
      this.speechService.pause();
    }
  }
}
