/** One piece of text given to the browser's voice; a test says what the voice reports about it. */
export interface Spoken {
  text: string;
  rate: number;
  onend: () => void;
  onerror: () => void;
  onboundary: (event: { name: string; charIndex: number; charLength?: number }) => void;
}

/** Stands in for the browser's voice and its text highlights, which jsdom has not. Undone by `vi.unstubAllGlobals()`. */
export function stubVoice(): { spoken: Spoken[]; highlighted: (name: string) => string | undefined } {
  const spoken: Spoken[] = [];
  const highlights = new Map<string, { ranges: Range[] }>();
  vi.stubGlobal('speechSynthesis', { speak: (each: Spoken) => spoken.push(each), cancel: () => undefined });
  vi.stubGlobal(
    'SpeechSynthesisUtterance',
    class {
      constructor(readonly text: string) {}
    },
  );
  vi.stubGlobal('scrollBy', () => undefined);
  vi.stubGlobal('CSS', { highlights });
  vi.stubGlobal(
    'Highlight',
    class {
      readonly ranges: Range[];
      constructor(...ranges: Range[]) {
        this.ranges = ranges;
      }
    },
  );
  return { spoken, highlighted: (name) => highlights.get(name)?.ranges.join('') };
}
