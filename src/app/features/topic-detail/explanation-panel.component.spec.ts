import { ExplanationContent } from '../../core/models/explanation.models';
import { TestPage, openPage } from '../../../testing/page';
import { ExplanationPanelComponent } from './explanation-panel.component';

const content: ExplanationContent = {
  summary: 'A map finds by key.',
  analogy: '',
  keyPoints: [],
  howItWorks: [],
  example: { title: '', language: '', code: '', explanation: '' },
  realWorldExample: { title: '', scenario: '', howItApplies: '' },
  commonMistakes: [],
  interviewTip: '',
};
const saved = { questionId: 7, content, provider: 'GEMINI', model: 'some-model', updatedAt: '' };
const URL = '/items/7/explanation';

async function open(admin = false): Promise<{ page: TestPage<ExplanationPanelComponent>; loaded: (ExplanationContent | null)[] }> {
  const page = await openPage(ExplanationPanelComponent, { itemId: 7 });
  const loaded: (ExplanationContent | null)[] = [];
  page.fixture.componentInstance.loaded.subscribe((each) => loaded.push(each));
  await page.answer('GET', '/users/me', { id: 1, displayName: 'Tester', admin });
  return { page, loaded };
}

describe('ExplanationPanelComponent', () => {
  it('shows a saved explanation without asking the AI', async () => {
    const { page, loaded } = await open();
    expect(page.text).toContain('Looking for a detailed explanation…');
    await page.answer('GET', URL, saved);

    expect(page.requests('POST', URL)).toHaveLength(0);
    expect(page.text).toContain('A map finds by key.');
    expect(page.text).toContain('AI · some-model');
    expect(page.find('Rewrite')).toBeUndefined();
    expect(loaded).toEqual([content]);
  });

  it('asks the AI once when none is saved', async () => {
    const { page } = await open();
    await page.fail('GET', URL, 404);
    expect(page.text).toContain('Writing a detailed explanation with AI.');
    await page.answer('POST', URL, saved);

    expect(page.text).toContain('A map finds by key.');
  });

  it('shows the server’s reason and tries again when asked', async () => {
    const { page, loaded } = await open();
    await page.fail('GET', URL, 404);
    await page.fail('POST', URL, 409, 'AI is switched off');
    expect(page.text).toContain('Could not write the explanation. AI is switched off.');
    expect(loaded).toEqual([null]);

    await page.click('Try again');
    await page.answer('GET', URL, saved);
    expect(page.text).toContain('A map finds by key.');
  });

  it('stops waiting, and starts again', async () => {
    const { page } = await open();
    await page.click('Stop');
    expect(page.text).toContain('Stopped.');

    await page.click('Start again');
    expect(page.text).toContain('Looking for a detailed explanation…');
  });

  it('lets an admin have it written again', async () => {
    const { page } = await open(true);
    await page.answer('GET', URL, saved);
    await page.click('Rewrite');
    await page.answer('DELETE', URL, null);
    await page.answer('POST', URL, { ...saved, content: { ...content, summary: 'A better one.' } });

    expect(page.text).toContain('A better one.');
  });

  it('looks up the next question when the panel moves to it', async () => {
    const { page } = await open();
    page.fixture.componentRef.setInput('itemId', 8);
    await page.settle();

    expect(page.requests('GET', '/items/8/explanation')).toHaveLength(1);
  });
});
