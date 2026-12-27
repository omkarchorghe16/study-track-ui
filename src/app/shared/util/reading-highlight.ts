import { ReadingChunk } from './reading-text';
import { scrollAreaOf, scrollNeeded } from './scroll-within';

/** Styled in src/styles/_reading.scss. */
export const SENTENCE_HIGHLIGHT = 'reading-sentence';
export const WORD_HIGHLIGHT = 'reading-word';
export const READING_CLASS = 'is-being-read';
/** Room kept free above and below what is being read, for the bars that stay on top. */
const EDGE_PIXELS = 100;

/**
 * Shows the place being read: marks its paragraph, list item or row, highlights the sentence and the current word, and
 * scrolls there when it is out of view. Sentence and word need the browser's custom highlights; the mark works everywhere.
 */
export class ReadingHighlight {
  private element: Element | null = null;

  showChunk(chunk: ReadingChunk): void {
    this.clear();
    this.element = chunk.element;
    this.element.classList.add(READING_CLASS);
    const ranges = this.highlight(SENTENCE_HIGHLIGHT, chunk, 0, chunk.text.length);
    this.bringIntoView(chunk.element, ranges);
  }

  /** The word starting at this position of the chunk's text; its length is worked out when the voice gives none. */
  showWord(chunk: ReadingChunk, start: number, length?: number): void {
    const wordLength = length || /^\S*/.exec(chunk.text.slice(start))![0].length;
    this.highlight(WORD_HIGHLIGHT, chunk, start, start + wordLength);
  }

  clear(): void {
    this.element?.classList.remove(READING_CLASS);
    this.element = null;
    const highlights = globalThis.CSS?.highlights;
    highlights?.delete(SENTENCE_HIGHLIGHT);
    highlights?.delete(WORD_HIGHLIGHT);
  }

  private highlight(name: string, chunk: ReadingChunk, from: number, to: number): Range[] {
    const ranges = chunk.spans.flatMap((span) => {
      const first = Math.max(span.start, from);
      const end = Math.min(span.start + span.length, to);
      if (end <= first) {
        return [];
      }
      const range = new Range();
      range.setStart(span.node, span.nodeStart + first - span.start);
      range.setEnd(span.node, span.nodeStart + end - span.start);
      return [range];
    });
    const highlights = globalThis.CSS?.highlights;
    if (highlights && typeof globalThis.Highlight !== 'undefined') {
      // A spoken word that is not in the text, such as a column name, leaves no word highlighted.
      if (ranges.length) {
        highlights.set(name, new Highlight(...ranges));
      } else {
        highlights.delete(name);
      }
    }
    return ranges;
  }

  /** A paragraph longer than what is seen at once is followed sentence by sentence. */
  private bringIntoView(element: Element, ranges: Range[]): void {
    const area = scrollAreaOf(element);
    const seen = area?.getBoundingClientRect() ?? { top: 0, bottom: globalThis.innerHeight };
    const whole = element.getBoundingClientRect();
    const tooLong = whole.height > seen.bottom - seen.top - 2 * EDGE_PIXELS;
    const box = tooLong ? ranges[0]?.getBoundingClientRect?.() : whole;
    if (!box) {
      return;
    }
    const inside = scrollNeeded(box, seen.top, seen.bottom, EDGE_PIXELS);
    if (inside) {
      (area ?? globalThis).scrollBy({ top: inside });
    }
    // On a low window the part that scrolls can itself be out of view.
    const inWindow = area ? scrollNeeded({ top: box.top - inside, bottom: box.bottom - inside }, 0, globalThis.innerHeight, 0) : 0;
    if (inWindow) {
      globalThis.scrollBy({ top: inWindow });
    }
  }
}
