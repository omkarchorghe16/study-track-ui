import { Component, input } from '@angular/core';

export interface DiagramBox {
  x: number;
  y: number;
  width: number;
  title: string;
  note: string;
}

export interface DiagramArrow {
  /** SVG path, ending where the arrow head goes. */
  path: string;
  /** The same arrow in words, for screen readers. */
  says: string;
  label?: { x: number; y: number; text: string };
}

/** Boxes and arrows drawn as SVG in the theme's colours. */
@Component({
  selector: 'app-flow-diagram',
  template: `
    <div class="scroll" role="region" tabindex="0" [attr.aria-label]="label() || name()">
      <svg
        [class.own-size]="ownSize()"
        [attr.width]="ownSize() ? width() : null"
        [style.min-width.px]="ownSize() ? width() * smallest : null"
        [attr.viewBox]="'0 0 ' + width() + ' ' + height()"
        aria-hidden="true"
      >
        <defs>
          <marker [attr.id]="'head-' + name()" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
            <path d="M0 0L10 5L0 10z" />
          </marker>
        </defs>
        @for (arrow of arrows(); track $index) {
          <path class="line" [attr.d]="arrow.path" [attr.marker-end]="'url(#head-' + name() + ')'" />
        }
        @for (arrow of arrows(); track $index) {
          @if (arrow.label; as label) {
            <text class="note on-line" [attr.x]="label.x" [attr.y]="label.y">{{ label.text }}</text>
          }
        }
        @for (box of boxes(); track box.title) {
          <rect [attr.x]="box.x" [attr.y]="box.y" [attr.width]="box.width" height="60" rx="10" />
          <text class="title" [attr.x]="box.x + box.width / 2" [attr.y]="box.y + (box.note ? 26 : 35)">{{ box.title }}</text>
          <text class="note" [attr.x]="box.x + box.width / 2" [attr.y]="box.y + 45">{{ box.note }}</text>
        }
      </svg>
    </div>
    <ul class="sr-only" data-reading="aloud">
      @for (arrow of arrows(); track $index) {
        <li>{{ arrow.says }}</li>
      }
    </ul>
  `,
  styles: `
    :host {
      display: block;
      /* Keeps the words for screen readers here instead of at the end of the page. */
      position: relative;
    }
    .scroll {
      overflow-x: auto;
    }
    svg {
      display: block;
      width: 100%;
      min-width: 720px;
    }
    /* Shrunk a little where it does not fit, then scrolled, so that its words stay readable. */
    svg.own-size {
      width: auto;
      max-width: 100%;
      height: auto;
    }
    rect {
      fill: var(--panel-raised);
      stroke: var(--border);
    }
    .line {
      fill: none;
      stroke: var(--muted);
      stroke-width: 1.5;
    }
    marker path {
      fill: var(--muted);
    }
    text {
      text-anchor: middle;
      fill: var(--text);
    }
    .title {
      font-size: var(--text-md);
      font-weight: 700;
    }
    .note {
      font-size: var(--text-xs);
      fill: var(--muted);
    }
    /* The line stops around its label. */
    .on-line {
      paint-order: stroke;
      stroke: var(--diagram-background, var(--panel));
      stroke-width: 6px;
      stroke-linejoin: round;
    }
  `,
})
export class FlowDiagramComponent {
  /** The part of its own size a diagram is shrunk to at most. */
  protected readonly smallest = 0.75;

  /** Also used in the arrow head's id, so it has to be unique on the page and without spaces. */
  readonly name = input.required<string>();
  /** Names the diagram for screen readers; the name does when there is none. */
  readonly label = input('');
  /** Drawn in its own size instead of as wide as the page. */
  readonly ownSize = input(false);
  readonly width = input(960);
  readonly height = input.required<number>();
  readonly boxes = input.required<DiagramBox[]>();
  readonly arrows = input.required<DiagramArrow[]>();
}
