import { TestBed } from '@angular/core/testing';
import { ThemeService } from '../../core/services/theme.service';
import { ToastService } from '../../core/services/toast.service';
import { TestPage, openPage } from '../../../testing/page';
import { SettingsComponent } from './settings.component';

const provider = (name: string, more: object = {}) => ({
  provider: name,
  defaultModel: `${name.toLowerCase()}-model`,
  defaultBaseUrl: `https://${name.toLowerCase()}.example`,
  apiKeyRequired: true,
  apiKeyConfigured: true,
  enabled: true,
  ...more,
});
const settings = {
  provider: 'GEMINI',
  model: 'my-model',
  baseUrl: 'https://gemini.example',
  enabled: true,
  saved: true,
  providers: [provider('GEMINI'), provider('GROQ', { apiKeyConfigured: false }), provider('OPENAI', { enabled: false })],
  fallbackOrder: ['GEMINI', 'GROQ'],
};

type Page = TestPage<SettingsComponent>;

async function open(): Promise<Page> {
  const page = await openPage(SettingsComponent);
  await page.answer('GET', '/settings/llm', settings);
  return page;
}

const field = (page: Page, name: string) => page.element.querySelector<HTMLInputElement>(`[name=${name}]`)!;

describe('SettingsComponent', () => {
  it('shows what the server uses, and only providers that are on', async () => {
    const page = await open();

    expect(field(page, 'model').value).toBe('my-model');
    expect(field(page, 'enabled').checked).toBe(true);
    expect(page.text).toContain('tries Google Gemini, then Groq (free tier)');
    expect(page.text).toContain('API key is set on the server.');
    expect(page.element.querySelectorAll('select[name=provider] option')).toHaveLength(2);
  });

  it('starts another provider from its own defaults and says when its key is missing', async () => {
    const page = await open();
    const choice = page.element.querySelector<HTMLSelectElement>('select[name=provider]')!;
    await page.type(choice, choice.options[1].value);

    expect(field(page, 'model').value).toBe('groq-model');
    expect(field(page, 'baseUrl').value).toBe('https://groq.example');
    expect(page.text).toContain('Set GROQ_API_KEY');
  });

  it('saves the form and shows what the server made of it', async () => {
    const page = await open();
    await page.type(field(page, 'model'), ' other ');
    await page.type(field(page, 'baseUrl'), '');
    await page.click('Save');

    const sent = await page.answer('PUT', '/settings/llm', { ...settings, model: 'other' });
    expect(sent.request.body).toEqual({ provider: 'GEMINI', model: 'other', baseUrl: null, enabled: true });
    expect(field(page, 'model').value).toBe('other');
    expect(field(page, 'baseUrl').value).toBe('https://gemini.example');
    expect(TestBed.inject(ToastService).toasts()[0].message).toBe('LLM settings saved.');
  });

  it('keeps the form and says why saving failed', async () => {
    const page = await open();
    await page.click('Save');
    await page.fail('PUT', '/settings/llm', 400, 'Base URL is not a valid URL');

    expect(page.text).toContain('Could not save the settings. Base URL is not a valid URL.');
  });

  it('tests the connection and shows the outcome', async () => {
    const page = await open();
    await page.click('Test connection');
    await page.answer('POST', '/settings/llm/test', { ok: true, message: 'Connected', provider: 'GEMINI', model: 'my-model' });
    expect(page.text).toContain('✓ Connected');

    await page.click('Test connection');
    await page.fail('POST', '/settings/llm/test', 500);
    expect(page.text).toContain('✕ Could not test the connection.');
  });

  it('offers to try again when the settings cannot be read', async () => {
    const page = await openPage(SettingsComponent);
    await page.fail('GET', '/settings/llm', 500);
    expect(page.text).toContain('Could not load the settings.');
    await page.click('Retry');
    await page.answer('GET', '/settings/llm', settings);

    expect(field(page, 'model').value).toBe('my-model');
  });

  it('changes how the app looks at once', async () => {
    const page = await open();
    const theme = TestBed.inject(ThemeService);
    page.element.querySelector<HTMLInputElement>('input[name=theme][value=light]')!.dispatchEvent(new Event('change'));
    await page.type(
      Array.from(page.element.querySelectorAll('select')).find((each) => each.textContent!.includes('Larger'))!,
      'larger',
    );

    expect(theme.mode()).toBe('light');
    expect(document.documentElement.dataset['text']).toBe('larger');
    theme.changeMode('dark');
    theme.changeTextSize('normal');
  });
});
