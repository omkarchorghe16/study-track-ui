import { Component, inject, input } from '@angular/core';
import { ToastService } from '../../core/services/toast.service';
import { copyContent } from '../util/copy-content';

/**
 * Copies a part of the page, with its formatting where the program it is pasted into can show it and as plain text
 * elsewhere. Stands beside the listen button of every answer.
 */
@Component({
  selector: 'app-copy-button',
  template: `
    <button type="button" class="btn btn-small" [attr.aria-label]="'Copy ' + what()" title="Copy" (click)="copy()">
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M9 9h11v11H9zM5 15H4V4h11v1" /></svg>
      @if (!iconOnly()) {
        Copy
      }
    </button>
  `,
  styles: `
    :host {
      display: inline-flex;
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
  `,
})
export class CopyButtonComponent {
  private readonly toastService = inject(ToastService);

  /** The element whose content is copied. */
  readonly source = input.required<Element>();
  /** What it holds, for the button's label: "the answer". */
  readonly what = input.required<string>();
  /** Without words, for a row with little room. */
  readonly iconOnly = input(false);

  protected async copy(): Promise<void> {
    try {
      const { html, text } = copyContent(this.source());
      if (typeof ClipboardItem === 'undefined') {
        await navigator.clipboard.writeText(text);
      } else {
        const parts = { 'text/html': html, 'text/plain': text };
        const blobs = Object.entries(parts).map(([type, part]) => [type, new Blob([part], { type })]);
        await navigator.clipboard.write([new ClipboardItem(Object.fromEntries(blobs))]);
      }
      this.toastService.showSuccess('Copied.');
    } catch {
      this.toastService.showError('Could not copy. Select the text and copy it with the keyboard.');
    }
  }
}
