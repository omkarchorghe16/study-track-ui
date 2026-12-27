import { openPage } from '../../../testing/page';
import { AiPromptsComponent } from './ai-prompts.component';

const URL = '/admin/ai/prompts';
const prompt = {
  key: 'SUBTOPIC_LESSON',
  name: 'Subtopic explanation',
  description: 'For a subtopic.',
  content: 'Explain the subtopic simply.',
  updatedAt: '2026-01-15T10:00:00Z',
};

async function openEditor() {
  const page = await openPage(AiPromptsComponent);
  await page.answer('GET', URL, [prompt]);
  await page.click('Edit prompt: Subtopic explanation');
  return { page, text: page.element.querySelector('textarea')! };
}

describe('AiPromptsComponent', () => {
  it('saves a changed prompt and closes the popup', async () => {
    const { page, text } = await openEditor();
    expect(text.value).toBe(prompt.content);
    expect(page.control('Save prompt').disabled).toBe(true);

    await page.type(text, 'Explain it with one diagram.');
    await page.click('Save prompt');
    const saved = await page.answer('PUT', `${URL}/SUBTOPIC_LESSON`, { ...prompt, content: 'Explain it with one diagram.' });
    expect(saved.request.body).toEqual({ content: 'Explain it with one diagram.' });
    expect(page.element.querySelector('dialog')!.open).toBe(false);

    await page.click('Edit prompt: Subtopic explanation');
    expect(text.value).toBe('Explain it with one diagram.');
  });

  it('keeps what was typed when saving fails, and refuses an empty prompt', async () => {
    const { page, text } = await openEditor();
    await page.type(text, ' ');
    expect(page.control('Save prompt').disabled).toBe(true);

    await page.type(text, 'Explain it with one diagram.');
    await page.click('Save prompt');
    await page.fail('PUT', `${URL}/SUBTOPIC_LESSON`, 500);
    expect(page.text).toContain('Could not save the prompt.');
    expect(text.value).toBe('Explain it with one diagram.');
  });

  it('can load again after a failure', async () => {
    const page = await openPage(AiPromptsComponent);
    await page.fail('GET', URL, 403, 'Only an admin can see the AI prompts');
    expect(page.text).toContain('Only an admin can see the AI prompts');
    await page.click('Retry');
    await page.answer('GET', URL, [prompt]);
    expect(page.text).toContain('Subtopic explanation');
  });
});
