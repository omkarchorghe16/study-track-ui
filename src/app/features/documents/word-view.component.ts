import { Component, ElementRef, effect, inject, input, signal, viewChild } from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { renderAsync } from 'docx-preview';

const SAFE_LINK = /^(https?:|mailto:|#)/i;

/**
 * Draws a Word file as it was written: its styles, tables and pictures. It goes into a frame that cannot run
 * scripts, so nothing inside the file can act.
 */
@Component({
  selector: 'app-word-view',
  standalone: true,
  template: `
    @if (failed()) {
      <p class="load-error" role="alert">This Word file could not be shown. Download it to open it on your computer.</p>
    }
    <iframe #frame sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox" title="Document"></iframe>
  `,
  styles: [
    `
      iframe {
        display: block;
        width: 100%;
        height: calc(100vh - 180px);
        border: 1px solid var(--border);
        border-radius: 6px;
        background: var(--sunken);
      }
    `,
  ],
})
export class WordViewComponent {
  private readonly frame = viewChild.required<ElementRef<HTMLIFrameElement>>('frame');
  private readonly document = inject(DOCUMENT);

  readonly file = input.required<Blob>();
  protected readonly failed = signal(false);

  constructor() {
    effect(() => void this.draw(this.file()));
  }

  private async draw(file: Blob): Promise<void> {
    const target = this.frame().nativeElement.contentDocument;
    if (!target) {
      return;
    }
    this.failed.set(false);
    const base = this.document.createElement('base');
    base.target = '_blank';
    const styles = this.document.createElement('div');
    target.head.replaceChildren(base, styles);
    target.body.replaceChildren();
    target.body.style.margin = '0';
    try {
      // An "altChunk" is a whole web page inside the file; it is left out.
      await renderAsync(file, target.body, styles, { useBase64URL: true, renderAltChunks: false });
      target.querySelectorAll('a[href]').forEach((link) => {
        if (!SAFE_LINK.test(link.getAttribute('href') ?? '')) {
          link.removeAttribute('href');
        }
      });
    } catch {
      this.failed.set(true);
    }
  }
}
