import { NgTemplateOutlet } from '@angular/common';
import { Component, DestroyRef, computed, inject, input } from '@angular/core';
import { SpeechService } from '../../core/services/speech.service';

/**
 * Reads a part of the page aloud and highlights the words as they are spoken; pressed again it stops. Not shown where the
 * browser cannot speak. The reading ends when the button leaves the page.
 */
@Component({
  selector: 'app-listen-button',
  imports: [NgTemplateOutlet],
  template: `
    @if (speechService.supported) {
      @if (iconOnly()) {
        <button
          type="button"
          class="icon-btn"
          [class.playing]="listening()"
          [attr.aria-label]="label()"
          [title]="listening() ? 'Stop' : 'Listen'"
          (click)="toggle()"
        >
          <ng-container [ngTemplateOutlet]="icon" />
        </button>
      } @else {
        <button type="button" class="btn btn-small" [class.playing]="listening()" [attr.aria-label]="label()" (click)="toggle()">
          <ng-container [ngTemplateOutlet]="icon" /> {{ listening() ? 'Stop' : 'Listen' }}
        </button>
      }
    }
    <ng-template #icon>
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        @if (listening()) {
          <rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor" />
        } @else {
          <path d="M11 5 6 9H3v6h3l5 4zM15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" />
        }
      </svg>
    </ng-template>
  `,
  styles: `
    :host {
      display: inline-block;
      flex: none;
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
    .playing {
      color: var(--accent);
    }
  `,
})
export class ListenButtonComponent {
  protected readonly speechService = inject(SpeechService);

  /** The element whose words are read. */
  readonly source = input.required<Element>();
  /** What it holds, for the button's label: "the answer". */
  readonly what = input.required<string>();
  readonly iconOnly = input(false);

  protected readonly listening = computed(() => this.speechService.source() === this.source());
  protected readonly label = computed(() => `${this.listening() ? 'Stop listening to' : 'Listen to'} ${this.what()}`);

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      if (this.listening()) {
        this.speechService.stop();
      }
    });
  }

  protected toggle(): void {
    if (this.listening()) {
      this.speechService.stop();
    } else {
      this.speechService.read(this.source());
    }
  }
}
