import { MAX_CHUNK_LENGTH, ReadingChunk, collectReading, isStillShown } from './reading-text';

function page(html: string): HTMLElement {
  document.body.innerHTML = `<div class="around"><main>${html}</main></div>`;
  return document.querySelector('main')!;
}
const texts = (html: string) => collectReading(page(html)).map((chunk) => chunk.text);
/** The words the chunk points at on the page, and the same positions in what is spoken. */
const shown = (chunk: ReadingChunk) => chunk.spans.map((span) => span.node.data.slice(span.nodeStart, span.nodeStart + span.length));
const spoken = (chunk: ReadingChunk) => chunk.spans.map((span) => chunk.text.slice(span.start, span.start + span.length));

describe('reading text', () => {
  afterEach(() => (document.body.innerHTML = ''));

  it('reads text but not code, controls, status lines or hidden parts', () => {
    expect(
      texts(`<h3>Answer</h3><ul><li>One</li><li>Two</li></ul><pre>int x;</pre><button>Save</button><p role="status">Loading</p>
        <p data-reading="skip">AI model</p><p><span aria-hidden="true">x</span> ✓ Done</p><span class="sr-only">Hidden</span>
        <details><summary>More</summary><p>Closed</p></details><details open><summary>More</summary><p>Opened</p></details>`),
    ).toEqual(['Answer.', 'One.', 'Two.', 'Done.', 'Opened.']);
  });

  it('reads a table row by row, with the names of its columns', () => {
    expect(
      texts(`<table><thead><tr><th>Aspect</th><th>Map</th></tr></thead><tbody><tr><td>Order</td><td>None</td></tr></tbody></table>`),
    ).toEqual(['Order. Map: None.']);
  });

  it('knows where on the page each word stands, and keeps words and punctuation together', () => {
    const chunk = collectReading(page('<p>  → A <code>Map</code>, or <b>Hash</b>Map</p>'))[0];

    expect(chunk.text).toBe('A Map, or HashMap.');
    expect(chunk.element.tagName).toBe('P');
    expect(shown(chunk)).toEqual(['A', 'Map', ', or', 'Hash', 'Map']);
    expect(spoken(chunk)).toEqual(shown(chunk));
  });

  it('pauses at line breaks the page shows, and only at those', () => {
    expect(texts('<p>One<br>Two</p>')).toEqual(['One. Two.']);
    expect(texts('<p>One\ntwo</p>')).toEqual(['One\ntwo.']);
    const lines = collectReading(page('<p style="white-space: pre-line">First\n\nSecond</p>'))[0];
    expect(lines.text).toBe('First. Second.');
    expect(shown(lines)).toEqual(['First', 'Second']);
  });

  it('reads a diagram by its arrows and points at the diagram', () => {
    const [chunk] = collectReading(
      page(
        '<app-flow-diagram><svg><text>Key</text></svg><ul class="sr-only" data-reading="aloud"><li>Key to Bucket</li></ul></app-flow-diagram>',
      ),
    );
    expect(chunk.text).toBe('Key to Bucket.');
    expect(chunk.element.tagName).toBe('APP-FLOW-DIAGRAM');
  });

  it('reads a picture that is shown before its introduction after it', () => {
    expect(
      texts(`<section data-reading="after-next"><h3>Picture</h3><p>A to B</p></section><section><h3>Intro</h3><p>Words</p></section>
        <section><p>Rest</p></section>`),
    ).toEqual(['Intro.', 'Words.', 'Picture.', 'A to B.', 'Rest.']);
    expect(texts('<section data-reading="after-next"><p>Only a picture</p></section>')).toEqual(['Only a picture.']);
  });

  it('never points outside the part being read', () => {
    const root = page('<button><span>The question</span></button>').querySelector('span')!;
    const [chunk] = collectReading(root);
    expect(chunk.text).toBe('The question.');
    expect(chunk.element).toBe(root);
  });

  it('keeps the places when long text is cut into short pieces', () => {
    const long = `${'word '.repeat(60).trim()}. ${'next '.repeat(60).trim()}.`;
    const chunks = collectReading(page(`<p>${long}</p>`));

    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.every((chunk) => chunk.text.length <= MAX_CHUNK_LENGTH)).toBe(true);
    expect(chunks.map((chunk) => chunk.text).join(' ')).toBe(long);
    chunks.forEach((chunk) => expect(shown(chunk)).toEqual([chunk.text]));
  });

  it('notices words that changed or are gone', () => {
    const root = page('<p>Old</p><p>Other</p>');
    const [changed, gone] = collectReading(root);
    expect(isStillShown(changed) && isStillShown(gone)).toBe(true);

    root.querySelector('p')!.firstChild!.nodeValue = 'New';
    root.lastElementChild!.remove();
    expect(isStillShown(changed) || isStillShown(gone)).toBe(false);
  });
});
