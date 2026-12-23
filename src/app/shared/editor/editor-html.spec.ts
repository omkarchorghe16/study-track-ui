import { altTextFor, parseTags, plainTextToHtml, toStoredHtml } from './editor-html';

describe('editor HTML helpers', () => {
  it('stores an empty editor as null but keeps images', () => {
    expect(toStoredHtml('<p><br></p>')).toBeNull();
    expect(toStoredHtml('<p><img src="/api/v1/media/1"></p>')).toBe('<p><img src="/api/v1/media/1"></p>');
  });

  it('lower-cases and de-duplicates tags', () => {
    expect(parseTags('Java, spring ,java,')).toEqual(['java', 'spring']);
  });

  it('escapes plain text and keeps paragraphs and line breaks', () => {
    expect(plainTextToHtml('a < b\nc\n\n<script>')).toBe('<p>a &lt; b<br>c</p><p>&lt;script&gt;</p>');
    expect(plainTextToHtml('  ')).toBeNull();
  });

  it('turns a file name into alt text', () => {
    expect(altTextFor(new File([], 'binary-tree_diagram.png'))).toBe('binary tree diagram');
  });
});
