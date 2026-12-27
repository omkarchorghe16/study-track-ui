import { htmlToSpeakableText, lessonToSpeakableText, splitIntoSpeechChunks } from './speech-text';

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

  it('reads a lesson section by section and leaves its code out', () => {
    const none = { title: '', text: '', items: [], headers: [], rows: [], language: '', code: '', arrows: [] };
    const text = lessonToSpeakableText({
      sections: [
        { ...none, kind: 'TEXT', title: 'Big picture', text: 'Keys find values.\n\nFast' },
        { ...none, kind: 'STEPS', items: ['Hash the key'] },
        { ...none, kind: 'TABLE', headers: ['Aspect', 'Map'], rows: [['Order', 'None']] },
        { ...none, kind: 'CODE', text: 'A small map', language: 'java', code: 'int secret;' },
        {
          ...none,
          kind: 'DIAGRAM',
          arrows: [
            { from: 'Key', to: 'Bucket', label: 'hash' },
            { from: 'Bucket', to: 'Value', label: '' },
          ],
        },
      ],
    });
    expect(text).toBe(
      'Big picture. Keys find values. Fast. Step 1. Hash the key. Order, Map: None. A small map. Key to Bucket: hash. Bucket to Value.',
    );
  });
});
