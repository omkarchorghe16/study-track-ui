import { TestBed } from '@angular/core/testing';
import { stubVoice } from '../../../testing/voice';
import { READING_CLASS, SENTENCE_HIGHLIGHT, WORD_HIGHLIGHT } from '../../shared/util/reading-highlight';
import { SpeechService } from './speech.service';

describe('SpeechService', () => {
  let voice: ReturnType<typeof stubVoice>;
  let speech: SpeechService;
  const add = (html: string) => {
    const element = document.createElement('div');
    element.innerHTML = html;
    document.body.append(element);
    return element;
  };
  const marked = () => Array.from(document.querySelectorAll(`.${READING_CLASS}`), (each) => each.textContent);

  beforeEach(() => {
    localStorage.clear();
    voice = stubVoice();
    speech = TestBed.inject(SpeechService);
  });

  afterEach(() => {
    speech.stop();
    document.body.innerHTML = '';
    vi.unstubAllGlobals();
  });

  it('reads piece after piece, marking each, and then says it is finished', () => {
    const answer = add('<p>First part</p><p>Second part</p>');
    speech.read(answer);
    expect(speech.source()).toBe(answer);
    expect(voice.spoken.map((each) => each.text)).toEqual(['First part.']);
    expect(marked()).toEqual(['First part']);
    expect(voice.highlighted(SENTENCE_HIGHLIGHT)).toBe('First part');

    voice.spoken[0].onend();
    expect(marked()).toEqual(['Second part']);
    voice.spoken[1].onend();
    expect(speech.source()).toBeNull();
    expect(marked()).toEqual([]);
    expect(voice.highlighted(SENTENCE_HIGHLIGHT)).toBeUndefined();
  });

  it('highlights the word being spoken, with or without its length', () => {
    speech.read(add('<p>Banks <b>lend</b> money</p>'));
    voice.spoken[0].onboundary({ name: 'sentence', charIndex: 0 });
    expect(voice.highlighted(WORD_HIGHLIGHT)).toBeUndefined();
    voice.spoken[0].onboundary({ name: 'word', charIndex: 6 });
    expect(voice.highlighted(WORD_HIGHLIGHT)).toBe('lend');
    voice.spoken[0].onboundary({ name: 'word', charIndex: 11, charLength: 5 });
    expect(voice.highlighted(WORD_HIGHLIGHT)).toBe('money');
  });

  it('stops the first reading when another starts, whatever the first one still reports', () => {
    speech.read(add('<p>One</p>'));
    const two = add('<p>Two words</p>');
    speech.read(two);

    voice.spoken[0].onboundary({ name: 'word', charIndex: 0 });
    voice.spoken[0].onend();
    voice.spoken[0].onerror();

    expect(voice.spoken.map((each) => each.text)).toEqual(['One.', 'Two words.']);
    expect(speech.source()).toBe(two);
    expect(voice.highlighted(WORD_HIGHLIGHT)).toBeUndefined();
  });

  it('is no longer reading after a failure, a stop or nothing to say', () => {
    speech.read(add('<p>One</p>'));
    voice.spoken[0].onerror();
    expect(speech.source()).toBeNull();

    speech.read(add('<p>Two</p>'));
    speech.stop();
    expect(speech.source()).toBeNull();

    speech.read(add('<pre>code only</pre>'));
    expect(speech.source()).toBeNull();
    expect(voice.spoken).toHaveLength(2);
  });

  it('stops when the words change, but not when something is added beside them', async () => {
    const answer = add('<p>One</p><p>Two</p>');
    speech.read(answer);
    answer.append(document.createElement('p'));
    await Promise.resolve();
    expect(speech.source()).toBe(answer);

    answer.children[1].firstChild!.nodeValue = 'Another question';
    await Promise.resolve();
    expect(speech.source()).toBeNull();
  });

  it('pauses with its place marked, and goes on with that piece', () => {
    const answer = add('<p>One</p><p>Two</p>');
    speech.read(answer);
    voice.spoken[0].onend();
    speech.pause();
    voice.spoken[1].onend();
    expect([speech.paused(), speech.source(), marked()]).toEqual([true, answer, ['Two']]);
    expect(voice.spoken).toHaveLength(2);

    speech.resume();
    expect(speech.paused()).toBe(false);
    expect(voice.spoken[2].text).toBe('Two.');

    speech.pause();
    speech.read(add('<p>Other</p>'));
    expect(speech.paused()).toBe(false);
  });

  it('repeats the piece at a new speed, waits with it while paused, and remembers it', () => {
    speech.read(add('<p>One</p>'));
    speech.setSpeed(1.5);
    expect(voice.spoken.map((each) => [each.text, each.rate])).toEqual([
      ['One.', 1],
      ['One.', 1.5],
    ]);
    speech.pause();
    speech.setSpeed(1.25);
    expect(voice.spoken).toHaveLength(2);

    TestBed.resetTestingModule();
    expect(TestBed.inject(SpeechService).speed()).toBe(1.25);
  });

  it('scrolls the part of the page that scrolls by itself', () => {
    const area = add('<p>Below</p>');
    area.style.overflowY = 'auto';
    Object.defineProperties(area, { scrollHeight: { value: 900 }, clientHeight: { value: 300 } });
    area.getBoundingClientRect = () => ({ top: 100, bottom: 400, height: 300 }) as DOMRect;
    area.children[0].getBoundingClientRect = () => ({ top: 600, bottom: 620, height: 20 }) as DOMRect;
    const scrolled = (area.scrollBy = vi.fn());

    speech.read(area.children[0].parentElement!);
    expect(scrolled).toHaveBeenCalledWith({ top: 360 });
  });

  it('scrolls to what is read only when it is out of view', () => {
    const scrollBy = vi.fn();
    vi.stubGlobal('scrollBy', scrollBy);
    const answer = add('<p>Seen</p><p>Below</p>');
    const box = (top: number) => () => ({ top, bottom: top + 20, height: 20 }) as DOMRect;
    answer.children[0].getBoundingClientRect = box(200);
    answer.children[1].getBoundingClientRect = box(5000);

    speech.read(answer);
    expect(scrollBy).not.toHaveBeenCalled();
    voice.spoken[0].onend();
    expect(scrollBy).toHaveBeenCalledTimes(1);
  });
});
