import { TestBed } from '@angular/core/testing';
import { SpeechService } from './speech.service';

interface Spoken {
  text: string;
  onend?: () => void;
  onerror?: () => void;
}

describe('SpeechService', () => {
  let spoken: Spoken[];
  let cancelled: number;

  beforeEach(() => {
    spoken = [];
    cancelled = 0;
    vi.stubGlobal('speechSynthesis', { speak: (each: Spoken) => spoken.push(each), cancel: () => cancelled++ });
    vi.stubGlobal(
      'SpeechSynthesisUtterance',
      class {
        constructor(readonly text: string) {}
      },
    );
  });

  afterEach(() => vi.unstubAllGlobals());

  it('reads piece after piece and then says it is finished', () => {
    const speech = TestBed.inject(SpeechService);
    speech.speakText('answer-1', `${'First sentence is long. '.repeat(9)}${'Second one too. '.repeat(9)}`);
    expect(speech.speakingKey()).toBe('answer-1');
    expect(spoken).toHaveLength(1);

    spoken[0].onend!();
    expect(spoken).toHaveLength(2);
    spoken[1].onend!();
    expect(speech.speakingKey()).toBeNull();
  });

  it('stops the first reading when another starts, whatever the first one still reports', () => {
    const speech = TestBed.inject(SpeechService);
    speech.speakHtml('one', '<p>One.</p>');
    speech.speakHtml('two', '<p>Two.</p>');

    spoken[0].onend!();
    spoken[0].onerror!();

    expect(cancelled).toBe(2);
    expect(spoken.map((each) => each.text)).toEqual(['One.', 'Two.']);
    expect(speech.speakingKey()).toBe('two');
  });

  it('is no longer reading after a failure, a stop or nothing to say', () => {
    const speech = TestBed.inject(SpeechService);
    speech.speakText('one', 'One.');
    spoken[0].onerror!();
    expect(speech.speakingKey()).toBeNull();

    speech.speakText('two', 'Two.');
    speech.stop();
    expect(speech.speakingKey()).toBeNull();

    speech.speakHtml('three', '<pre>code only</pre>');
    expect(speech.speakingKey()).toBeNull();
    expect(spoken).toHaveLength(2);
  });
});
