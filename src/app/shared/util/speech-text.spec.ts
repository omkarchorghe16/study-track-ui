import { htmlToSpeakableText, splitIntoSpeechChunks } from './speech-text';

describe('speech text', () => {
  it('leaves code blocks out and ends list items as sentences', () => {
    expect(htmlToSpeakableText('<ul><li>One</li><li>Two</li></ul><pre>int x;</pre>')).toBe('One. Two.');
    expect(htmlToSpeakableText(null)).toBe('');
  });

  it('splits long text into short pieces', () => {
    const chunks = splitIntoSpeechChunks('This is a sentence. '.repeat(40));
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.every((chunk) => chunk.length <= 220)).toBe(true);
  });
});
