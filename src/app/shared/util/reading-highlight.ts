import { ReadingChunk } from './reading-text';

/** Styled in src/styles/_reading.scss. */
export const SENTENCE_HIGHLIGHT = 'reading-sentence';
export const WORD_HIGHLIGHT = 'reading-word';
export const READING_CLASS = 'is-being-read';
/** Room kept free above and below what is being read. */
const EDGE_PIXELS = 70;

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

  /** A paragraph longer than the window is followed sentence by sentence. */
  private bringIntoView(element: Element, ranges: Range[]): void {
    const room = globalThis.innerHeight - 2 * EDGE_PIXELS;
    const whole = element.getBoundingClientRect();
    const box = whole.height > room ? ranges[0]?.getBoundingClientRect?.() : whole;
    if (box && (box.top < EDGE_PIXELS || box.bottom > globalThis.innerHeight - EDGE_PIXELS)) {
      globalThis.scrollBy({ top: box.top - (globalThis.innerHeight - box.height) / 2 });
    }
  }
}
