/**
 * What is read aloud is taken from the page itself, so that each spoken word has its place there to highlight. Code,
 * buttons, status lines, closed "Explain more" parts and anything marked data-reading="skip" are left out.
 */

/** Browsers may stop in the middle of a long text, so it is spoken in pieces no longer than this. */
export const MAX_CHUNK_LENGTH = 220;

/** Each of these is read as its own sentence; a table row is one, with its column names. */
const BLOCKS = 'h1,h2,h3,h4,h5,h6,p,li,dt,dd,tr,div,section,blockquote,figcaption';
const SKIPPED = [
  '[data-reading="skip"]',
  '[aria-hidden="true"]',
  '[role="status"]',
  '[role="alert"]',
  // A diagram's arrows in words are off screen, yet they are how it is read.
  '.sr-only:not([data-reading="aloud"])',
  'pre,button,form,label,summary,thead,script,style,svg',
  'details:not([open])',
].join(',');
/** Marks that a voice would name aloud. They are replaced by spaces, which keeps every other character in place. */
const SILENT_MARKS = /[▲▼●→←↓↑★☆✓✗⚠·|*`]/g;

/** Where a stretch of the spoken text stands in the page. */
interface Span {
  start: number;
  length: number;
  node: Text;
  nodeStart: number;
  /** All of the node's text when it was collected, to notice that the page now says something else. */
  nodeText: string;
}

export interface ReadingChunk {
  text: string;
  /** The paragraph, list item, row or diagram it comes from. */
  element: Element;
  /** Positions are within text. */
  spans: Span[];
}

/** The words under the element in reading order, cut into pieces to speak one after the other. */
export function collectReading(root: Element): ReadingChunk[] {
  return introductionFirst(collectBlocks(root)).flatMap(cutBlock);
}

/** What is marked data-reading="after-next", a picture shown before its introduction, is read after the element that follows it. */
function introductionFirst(blocks: ReadingChunk[]): ReadingChunk[] {
  const marked = blocks.map((block) => block.element.closest('[data-reading="after-next"]')).find(Boolean);
  const next = marked?.nextElementSibling;
  if (!next) {
    return blocks;
  }
  const picture = blocks.filter((block) => marked.contains(block.element));
  const others = blocks.filter((block) => !marked.contains(block.element));
  const end = others.map((block) => next.contains(block.element)).lastIndexOf(true) + 1;
  return [...others.slice(0, end), ...picture, ...others.slice(end)];
}

/** False once the words were replaced or taken off the page. */
export function isStillShown(chunk: ReadingChunk): boolean {
  return chunk.spans.every(({ node, nodeText }) => node.isConnected && node.data === nodeText);
}

function collectBlocks(root: Element): ReadingChunk[] {
  const blocks: ReadingChunk[] = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, (node) =>
    node instanceof Element && node.matches(SKIPPED) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT,
  );
  let cell: Element | null = null;
  /** What stands between the last words and the next ones of the same block. */
  let gap: '' | ' ' | '. ' = '';
  while (walker.nextNode()) {
    const node = walker.currentNode;
    if (!(node instanceof Text)) {
      gap = (node as Element).tagName === 'BR' ? '. ' : gap;
      continue;
    }
    const parent = node.parentElement!;
    const element = blockOf(parent, root);
    for (const [index, line] of linesOf(node).entries()) {
      const words = line[0].replace(SILENT_MARKS, ' ');
      if (!words.trim()) {
        gap ||= ' ';
        continue;
      }
      let block = blocks.at(-1);
      if (block?.element !== element) {
        block = { element, text: '', spans: [] };
        blocks.push(block);
        cell = null;
      }
      const nextCell = element.tagName === 'TR' ? parent.closest('td,th') : null;
      if (block.text) {
        if (nextCell !== cell || index > 0) {
          gap = '. ';
        } else if (/^\s/.test(words)) {
          gap ||= ' ';
        }
        block.text += gap === '. ' && endsSentence(block.text) ? ' ' : gap;
      }
      if (nextCell !== cell) {
        block.text += columnName(nextCell);
        cell = nextCell;
      }
      const spoken = words.trim();
      const nodeStart = line.index + words.length - words.trimStart().length;
      block.spans.push({ start: block.text.length, length: spoken.length, node, nodeStart, nodeText: node.data });
      block.text += spoken;
      gap = /\s$/.test(words) ? ' ' : '';
    }
  }
  return blocks.map((block) => ({ ...block, element: block.element.closest('app-flow-diagram') ?? block.element }));
}

function blockOf(parent: Element, root: Element): Element {
  const block = parent.closest('tr') ?? parent.closest(BLOCKS);
  return block && root.contains(block) ? block : root;
}

/** The node's lines where the page shows its line breaks, else all of it as one. */
function linesOf(node: Text): RegExpExecArray[] {
  const showsLines = getComputedStyle(node.parentElement!).whiteSpace.startsWith('pre');
  return [...node.data.matchAll(showsLines ? /[^\n]+/g : /[^]+/g)];
}

/** "Order: " before a cell of the column Order; nothing for the first column, which names the row. */
function columnName(cell: Element | null): string {
  const index = cell ? Array.from(cell.parentElement!.children).indexOf(cell) : 0;
  const heading = index > 0 ? cell!.closest('table')?.querySelectorAll('thead th')[index]?.textContent?.trim() : '';
  return heading ? `${heading}: ` : '';
}

function endsSentence(text: string): boolean {
  return /[.!?:]$/.test(text);
}

function cutBlock(block: ReadingChunk): ReadingChunk[] {
  // Ends with punctuation, so that the voice pauses.
  const text = endsSentence(block.text) ? block.text : `${block.text}.`;
  let end = 0;
  return cutText(text).map((piece) => {
    const start = text.indexOf(piece, end);
    end = start + piece.length;
    const spans = block.spans.flatMap((span) => {
      const first = Math.max(span.start, start);
      const last = Math.min(span.start + span.length, end);
      return last > first ? [{ ...span, start: first - start, length: last - first, nodeStart: span.nodeStart + first - span.start }] : [];
    });
    return { text: piece, element: block.element, spans };
  });
}

/** Cut after a sentence where possible, else between words. */
function cutText(text: string): string[] {
  const pieces: string[] = [];
  let rest = text;
  while (rest.length > MAX_CHUNK_LENGTH) {
    const window = rest.slice(0, MAX_CHUNK_LENGTH + 1);
    const sentenceEnd = Math.max(...['. ', '? ', '! '].map((end) => window.lastIndexOf(end)));
    const space = window.lastIndexOf(' ');
    const cut = sentenceEnd > 0 ? sentenceEnd + 1 : space > 0 ? space : MAX_CHUNK_LENGTH;
    pieces.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  return rest ? [...pieces, rest] : pieces;
}
