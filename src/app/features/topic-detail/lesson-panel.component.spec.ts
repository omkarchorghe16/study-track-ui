import { Lesson, LessonSection } from '../../core/models/lesson.models';
import { TestPage, openPage } from '../../../testing/page';
import { LessonPanelComponent } from './lesson-panel.component';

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
const URL = '/topics/2/lesson';

async function open(admin = false): Promise<TestPage<LessonPanelComponent>> {
  const page = await openPage(LessonPanelComponent, { topicId: 2, subtopicId: 5, name: 'Maps' });
  await page.answer('GET', '/users/me', { id: 1, displayName: 'Tester', admin });
  return page;
}

describe('LessonPanelComponent', () => {
  it('shows a saved lesson at once, and only an admin can rewrite it', async () => {
    const page = await open();
    await page.answer('GET', URL, lesson(section({ title: 'In short', text: 'First part.\n\nSecond part.' })));

    expect(Array.from(page.element.querySelectorAll('app-lesson-view p'), (each) => each.textContent)).toEqual([
      'First part.',
      'Second part.',
    ]);
    expect(page.text).toContain('AI · some-model · Jan 15, 2026');
    expect(page.find('Rewrite the explanation of Maps')).toBeUndefined();
    expect(page.requests('POST', URL)).toHaveLength(0);
  });

  it('asks the AI only when the button is pressed', async () => {
    const page = await open();
    await page.fail('GET', URL, 404);
    expect(page.requests('POST', URL)).toHaveLength(0);

    await page.click('Explain with AI: Maps');
    expect(page.text).toContain('The AI is writing.');
    const asked = await page.answer('POST', URL, lesson(section({ text: 'Keys and values.' })));
    expect(asked.request.params.get('subtopicId')).toBe('5');
    expect(asked.request.params.has('rewrite')).toBe(false);
    expect(page.text).toContain('Keys and values.');
  });

  it('says why the AI could not answer and offers the button again', async () => {
    const page = await open();
    await page.fail('GET', URL, 404);
    await page.click('Explain with AI: Maps');
    await page.fail('POST', URL, 424, 'Gemini is busy');

    expect(page.text).toContain('Could not write the explanation. Gemini is busy.');
    expect(page.find('Explain with AI: Maps')).toBeDefined();
  });

  it('keeps the saved lesson when a rewrite fails', async () => {
    const page = await open(true);
    await page.answer('GET', URL, lesson(section({ text: 'Old words.' })));
    await page.click('Rewrite the explanation of Maps');
    expect(page.text).toContain('Old words.');
    const [asked] = page.requests('POST', URL);
    expect(asked.request.params.get('rewrite')).toBe('true');
    asked.flush({ message: 'Gemini is busy' }, { status: 424, statusText: 'Failed' });
    await page.settle();

    expect(page.text).toContain('Old words.');
    expect(page.text).toContain('Gemini is busy.');
  });

  it('stops waiting, and tries again after a failed load', async () => {
    const page = await open();
    await page.fail('GET', URL, 500);
    expect(page.text).toContain('Could not load the explanation.');
    await page.click('Retry');
    await page.fail('GET', URL, 404);

    await page.click('Explain with AI: Maps');
    await page.click('Stop');
    expect(page.find('Explain with AI: Maps')).toBeDefined();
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
      lesson(
        section({ kind: 'LIST', items: ['Point'] }),
        section({ kind: 'STEPS', items: ['Step'] }),
        section({ title: 'Map or List', kind: 'TABLE', headers: ['Aspect', 'Map'], rows: [['Order', 'None']] }),
        section({ kind: 'CODE', language: 'java', code: '<img src=x onerror=alert(1)>' }),
        section({ title: 'Lookup', kind: 'DIAGRAM', arrows: [{ from: 'Key', to: 'Bucket', label: 'hash' }] }),
      ),
    );

    const view = page.element.querySelector('app-lesson-view')!;
    expect(view.querySelector('ul li')!.textContent).toBe('Point');
    expect(view.querySelector('ol li')!.textContent).toBe('Step');
    expect(view.querySelector('td')!.textContent).toBe('Order');
    expect(view.querySelector('pre')!.textContent).toContain('<img src=x onerror=alert(1)>');
    expect(view.querySelector('img')).toBeNull();
    expect(view.querySelector('[aria-label="Lookup"] svg')).not.toBeNull();
    expect(view.textContent).toContain('Key → Bucket: hash');
  });
});
