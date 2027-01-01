import { TestBed } from '@angular/core/testing';
import { Lesson, LessonSection, LessonStatus } from '../../core/models/lesson.models';
import { SpeechService } from '../../core/services/speech.service';
import { TestPage, openPage } from '../../../testing/page';
import { stubVoice } from '../../../testing/voice';
import { LessonPanelComponent, POLL_MS } from './lesson-panel.component';

const section = (more: Partial<LessonSection>): LessonSection => ({
  title: '',
  kind: 'TEXT',
  text: '',
  items: [],
  headers: [],
  rows: [],
  language: '',
  code: '',
  arrows: [],
  ...more,
});
const lesson = (...sections: LessonSection[]): Lesson => ({
  topicId: 2,
  subtopicId: 5,
  content: { sections },
  provider: 'GEMINI',
  model: 'some-model',
  updatedAt: '2026-01-15T10:00:00Z',
});
const ready = (saved: Lesson): LessonStatus => ({ state: 'READY', lesson: saved });
const NONE: LessonStatus = { state: 'NONE' };
const WRITING: LessonStatus = { state: 'WRITING' };
const URL = '/topics/2/lesson';

async function open(admin = false): Promise<TestPage<LessonPanelComponent>> {
  const page = await openPage(LessonPanelComponent, { topicId: 2, subtopicId: 5, name: 'Maps' });
  await page.answer('GET', '/users/me', { id: 1, displayName: 'Tester', admin });
  return page;
}

/** Lets the pause between two looks pass; RxJS timers run on intervals. */
async function waitForNextLook(page: TestPage<LessonPanelComponent>): Promise<void> {
  vi.advanceTimersByTime(POLL_MS);
  await page.settle();
}

describe('LessonPanelComponent', () => {
  let voice: ReturnType<typeof stubVoice>;

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    voice = stubVoice();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('shows a saved lesson at once, and only an admin can rewrite it', async () => {
    const page = await open();
    await page.answer('GET', URL, ready(lesson(section({ title: 'In short', text: 'First part.\n\nSecond part.' }))));

    expect(Array.from(page.element.querySelectorAll('app-lesson-view p'), (each) => each.textContent)).toEqual([
      'First part.',
      'Second part.',
    ]);
    expect(page.text).toContain('AI · some-model · Jan 15, 2026');
    expect(page.find('Rewrite the explanation of Maps')).toBeUndefined();
    await waitForNextLook(page);
    expect(page.requests('GET', URL)).toHaveLength(0);
    expect(page.requests('POST', URL)).toHaveLength(0);
  });

  it('asks the AI only when the button is pressed, and looks again until the answer is there', async () => {
    const page = await open();
    await page.answer('GET', URL, NONE);
    expect(page.requests('POST', URL)).toHaveLength(0);

    await page.click('Explain with AI: Maps');
    const asked = await page.answer('POST', URL, WRITING);
    expect(asked.request.params.get('subtopicId')).toBe('5');
    expect(asked.request.params.has('rewrite')).toBe(false);
    expect(page.text).toContain('The AI is writing.');

    await waitForNextLook(page);
    await page.answer('GET', URL, WRITING);
    expect(page.text).toContain('The AI is writing.');
    await waitForNextLook(page);
    await page.answer('GET', URL, ready(lesson(section({ text: 'Keys and values.' }))));
    expect(page.text).toContain('Keys and values.');
    expect(page.text).not.toContain('The AI is writing.');
  });

  it('does not cancel the writing when the page is left, and waits for it again on coming back', async () => {
    const page = await open();
    await page.answer('GET', URL, NONE);
    await page.click('Explain with AI: Maps');
    page.fixture.componentRef.setInput('subtopicId', 6);
    await page.settle();
    expect(page.requests('POST', URL).map((each) => each.cancelled)).toEqual([false]);
    await page.answer('GET', URL, NONE);

    page.fixture.componentRef.setInput('subtopicId', 5);
    await page.settle();
    await page.answer('GET', URL, WRITING);
    expect(page.text).toContain('The AI is writing.');
    page.fixture.destroy();
    vi.advanceTimersByTime(POLL_MS);
    expect(page.requests('GET', URL)).toHaveLength(0);
  });

  it('says why the AI could not answer and offers the button again', async () => {
    const page = await open();
    await page.answer('GET', URL, NONE);
    await page.click('Explain with AI: Maps');
    await page.fail('POST', URL, 409, 'AI is turned off in Settings');
    expect(page.text).toContain('Could not write the explanation. AI is turned off in Settings.');

    await page.click('Explain with AI: Maps');
    await page.answer('POST', URL, { state: 'FAILED', problem: 'Gemini is busy.' });
    expect(page.text).toContain('Could not write the explanation. Gemini is busy.');
    expect(page.find('Explain with AI: Maps')).toBeDefined();
  });

  it('keeps the saved lesson when a rewrite fails', async () => {
    const page = await open(true);
    const old = lesson(section({ text: 'Old words.' }));
    await page.answer('GET', URL, ready(old));
    await page.click('Rewrite the explanation of Maps');
    const asked = await page.answer('POST', URL, { state: 'WRITING', lesson: old });
    expect(asked.request.params.get('rewrite')).toBe('true');
    expect(page.text).toContain('Old words.');
    expect(page.find('Rewrite the explanation of Maps')).toBeUndefined();

    await waitForNextLook(page);
    await page.answer('GET', URL, { state: 'FAILED', lesson: old, problem: 'Gemini is busy' });
    expect(page.text).toContain('Old words.');
    expect(page.text).toContain('Gemini is busy.');
  });

  it('tries again after a failed load', async () => {
    const page = await open();
    await page.fail('GET', URL, 500);
    expect(page.text).toContain('Could not load the explanation.');
    await page.click('Retry');
    await page.answer('GET', URL, NONE);
    expect(page.find('Explain with AI: Maps')).toBeDefined();
  });

  it('reads the lesson aloud, and stops when asked or when another subtopic is picked', async () => {
    const page = await open();
    await page.answer('GET', URL, ready(lesson(section({ title: 'In short', text: 'Keys and values.' }))));
    await page.click('Listen to the explanation of Maps');
    expect(voice.spoken.map((each) => each.text)).toEqual(['In short.']);
    voice.spoken[0].onend();
    expect(page.element.querySelector('.is-being-read')!.textContent).toBe('Keys and values.');
    const speech = TestBed.inject(SpeechService);
    await page.click('Pause reading the explanation of Maps');
    expect(speech.paused()).toBe(true);
    await page.click('Resume reading the explanation of Maps');
    expect(speech.paused()).toBe(false);
    await page.click('Stop listening to the explanation of Maps');
    expect(speech.source()).toBeNull();

    await page.click('Listen to the explanation of Maps');
    expect(speech.source()).not.toBeNull();
    page.fixture.componentRef.setInput('subtopicId', 6);
    await page.settle();
    expect(speech.source()).toBeNull();
  });

  it('stops reading when a rewritten lesson takes its place, but not while it is being written', async () => {
    const page = await open(true);
    const old = lesson(section({ text: 'Old words.' }));
    await page.answer('GET', URL, ready(old));
    await page.click('Listen to the explanation of Maps');
    await page.click('Rewrite the explanation of Maps');
    await page.answer('POST', URL, { state: 'WRITING', lesson: { ...old } });
    expect(page.find('Stop listening to the explanation of Maps')).toBeDefined();

    await waitForNextLook(page);
    await page.answer('GET', URL, ready({ ...lesson(section({ text: 'New words.' })), updatedAt: '2026-01-16T10:00:00Z' }));
    await page.settle();
    expect(page.text).toContain('New words.');
    expect(page.find('Listen to the explanation of Maps')).toBeDefined();
  });

  it('reads the next subtopic when another is picked, and lets the old answer go', async () => {
    const page = await open();
    page.fixture.componentRef.setInput('subtopicId', 6);
    await page.settle();

    const waiting = page.requests('GET', URL);
    expect(waiting.map((each) => [each.request.params.get('subtopicId'), each.cancelled])).toEqual([
      ['5', true],
      ['6', false],
    ]);
  });

  it('draws every kind of section, and code as text', async () => {
    const page = await open();
    await page.answer(
      'GET',
      URL,
      ready(
        lesson(
          section({ kind: 'LIST', items: ['Point'] }),
          section({ kind: 'STEPS', items: ['Step'] }),
          section({ title: 'Map or List', kind: 'TABLE', headers: ['Aspect', 'Map'], rows: [['Order', 'None']] }),
          section({ kind: 'CODE', language: 'java', code: '<img src=x onerror=alert(1)>' }),
          section({ title: 'Lookup', kind: 'DIAGRAM', arrows: [{ from: 'Key', to: 'Bucket', label: 'hash' }] }),
        ),
      ),
    );

    const view = page.element.querySelector('app-lesson-view')!;
    expect(view.querySelector('section h3')!.textContent).toBe('Lookup'); // the picture first
    expect(view.querySelector('ul:not(.sr-only) li')!.textContent).toBe('Point');
    expect(view.querySelector('ol li')!.textContent).toBe('Step');
    expect(view.querySelector('td')!.textContent).toBe('Order');
    expect(view.querySelector('pre')!.textContent).toContain('<img src=x onerror=alert(1)>');
    expect(view.querySelector('img')).toBeNull();
    expect(view.querySelector('[aria-label="Lookup"] svg')).not.toBeNull();
    expect(view.textContent).toContain('Key to Bucket: hash');
  });
});
