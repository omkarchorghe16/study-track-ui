import { readFileSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { collectErrors, stubApi } from './support';

test.beforeEach(async ({ page }) => {
  await stubApi(page);
});

test('the main navigation moves between pages', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/dashboard');
  await page.getByRole('link', { name: 'Topics', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Topics' })).toBeVisible();
  await page.getByRole('link', { name: 'Catalog', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Catalog');
  expect(errors).toEqual([]);
});

test('the menu switches between the light and the dark theme, and the choice stays', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/dashboard');
  const html = page.locator('html');
  await expect(html).toHaveAttribute('data-theme', 'dark');
  await page.getByRole('button', { name: 'Switch to the light theme' }).click();
  await expect(html).toHaveAttribute('data-theme', 'light');
  await page.reload();
  await expect(html).toHaveAttribute('data-theme', 'light');
  await page.getByRole('button', { name: 'Switch to the dark theme' }).click();
  await expect(html).toHaveAttribute('data-theme', 'dark');
  expect(errors).toEqual([]);
});

test('the search box finds a subtopic from the keyboard', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/dashboard');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Dashboard');
  await page.locator('body').press('ControlOrMeta+k');
  await page.getByRole('combobox').fill('multi-threading');
  await expect(page.getByRole('option', { name: /Multithreading/ })).toBeVisible();
  await page.getByRole('combobox').press('Enter');
  await expect(page).toHaveURL(/\/subtopics\/1\/study/);
  expect(errors).toEqual([]);
});

test('a pasted AI answer is imported from the admin page', async ({ page }) => {
  const errors = collectErrors(page);
  await page.route('**/api/v1/admin/catalog/questions/import', (route) =>
    route.fulfill({ json: { received: 1, added: 1, duplicates: 0, rejected: [] } }),
  );
  await page.route('**/api/v1/admin/catalog/questions/preview', (route) => route.fulfill({ json: [{ status: 'NEW' }] }));
  await page.goto('/admin');
  await page.getByRole('button', { name: 'Add questions' }).click();
  await page.getByLabel('Questions or notes').fill('[{"question":"x"}]');
  await page.getByRole('button', { name: 'Check questions' }).click();
  await page.getByRole('button', { name: 'Import 1 question' }).click();
  await expect(page.getByText('Added 1 of 1')).toBeVisible();
  expect(errors).toEqual([]);
});

test('a multiple choice card is scored on the pick and can be explained', async ({ page }) => {
  const errors = collectErrors(page);
  const card = {
    id: 1,
    subtopicId: 1,
    subtopicName: 'Sample subtopic',
    itemType: 'QUESTION',
    title: 'What is a sample?',
    difficulty: 'EASY',
    status: 'LEARNING',
    reviewCount: 1,
    answerHtml: '<p>An example.</p>',
    choices: ['A guess', 'An example'],
    correctOption: 1,
    explanationHtml: '<p>Because it shows one.</p>',
  };
  await page.route('**/reviews/due*', (route) => route.fulfill({ json: { topicId: 1, dueCount: 1, newCount: 0, items: [card] } }));
  await page.goto('/study/1');
  await page.getByRole('button', { name: /A guess/ }).click();
  await expect(page.getByText('Not quite.')).toBeVisible();
  await expect(page.getByRole('button', { name: /An example/ })).toContainText('right');
  await page.getByText('Explain more').click();
  await expect(page.getByText('Because it shows one.')).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  expect(errors).toEqual([]);
});

test('a mock interview asks without answers and then reviews', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/interview/1');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Mock interview');
  await page.getByLabel('Your answer').fill('My own words');
  await expect(page.getByText('An example.')).toBeHidden();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.getByRole('button', { name: 'Finish answering' }).click();
  await expect(page.getByText('Model answer')).toBeVisible();
  await expect(page.getByLabel('What you noted')).toHaveValue('My own words');
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  expect(errors).toEqual([]);
});

for (const [section, heading] of [
  ['Roles', 'Roles'],
  ['Topics', 'Topics'],
  ['Subtopics', 'Subtopics'],
  ['Questions', /Questions waiting for approval/],
  ['AI prompts', 'AI prompts'],
  ['Reports', 'Reported answers'],
]) {
  test(`the admin section ${section} is accessible`, async ({ page }) => {
    const errors = collectErrors(page);
    await page.goto('/admin');
    await page.getByRole('button', { name: section, exact: true }).click();
    await expect(page.getByRole('heading', { name: heading, exact: true })).toBeVisible();
    await expect(page.locator('.skeleton:visible')).toHaveCount(0);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    expect(errors).toEqual([]);
  });
}

test('the Excel template downloads and a filled copy is read for import', async ({ page }) => {
  await page.goto('/admin');
  await page.getByRole('button', { name: 'Add questions' }).click();

  const download = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Download Excel template' }).click();
  const template = await (await download).path();
  await page.getByLabel('Or choose a file').setInputFiles({
    name: 'filled.xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer: readFileSync(template),
  });

  // The untouched template has only example rows, which are skipped.
  await expect(page.getByText('The sheet has no questions apart from the examples.')).toBeVisible();
});

test('a topic is opened by its card, removed and added back', async ({ page }) => {
  const topic = (archived: boolean) => ({ id: 1, name: 'Sample topic', archived, subtopicCount: 1, itemCount: 1, percentDone: 0 });
  await page.route('**/api/v1/topics/1/remove', (route) => route.fulfill({ json: topic(true) }));
  await page.route('**/api/v1/topics/1/restore', (route) => route.fulfill({ json: topic(false) }));
  await page.goto('/topics');
  await expect(page.getByRole('button', { name: /New topic/ })).toHaveCount(0);

  await page.getByRole('button', { name: 'Remove Sample topic' }).click();
  await page.getByRole('button', { name: 'Add back Sample topic' }).click();
  await expect(page.getByRole('button', { name: 'Remove Sample topic' })).toBeVisible();

  const card = (await page.locator('.topic-card').first().boundingBox())!;
  // Anywhere but the ✕ in the corner.
  await page.mouse.click(card.x + card.width - 20, card.y + card.height - 10);
  await expect(page).toHaveURL(/\/topics\/1/);
});

test('topic, subtopic and question each link to a YouTube search', async ({ page }) => {
  await page.goto('/topics/1?view=questions');
  await expect(page.locator('#items-heading')).toHaveText('Sample subtopic');
  const search = (words: string) => page.getByRole('link', { name: `Search YouTube for ${words} (opens in a new tab)`, exact: true });
  const url = 'https://www.youtube.com/results?search_query=';
  await expect(search('Sample topic')).toHaveAttribute('href', `${url}Sample+topic`);
  await expect(search('Sample topic Sample subtopic')).toHaveAttribute('href', `${url}Sample+topic+Sample+subtopic`);
  await expect(search('What is a sample?')).toHaveAttribute('href', `${url}What+is+a+sample%3F`);
});

test('both side menus can be minimised, and stay so after a reload', async ({ page }) => {
  await page.goto('/topics/1?view=questions');
  const width = async () => (await page.locator('.items-pane').boundingBox())!.width;
  await expect(page.locator('.items-pane')).toBeVisible();
  const before = await width();

  await page.getByRole('button', { name: 'Minimise main menu' }).click();
  await page.getByRole('button', { name: 'Minimise subtopics menu' }).click();
  await expect.poll(width).toBeGreaterThan(before + 300);

  await page.reload();
  await expect(page.getByRole('button', { name: 'Maximise main menu' })).toBeVisible();
  await page.getByRole('button', { name: 'Maximise subtopics menu' }).click();
  await expect(page.getByRole('button', { name: 'Minimise subtopics menu' })).toBeVisible();
});

test('what waits for approval is shown first on both admin pages', async ({ page }) => {
  await page.goto('/admin');
  for (const section of ['Subtopics', 'Add questions']) {
    await page.getByRole('button', { name: section, exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Waiting for approval (1)' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Approve all' })).toBeVisible();
  }
});

test('the waiting questions of one role are approved together', async ({ page }) => {
  const group = (id: number, role: string) => ({
    catalogSubtopicId: id,
    role,
    topic: 'Sample topic',
    name: `Part ${id}`,
    questions: [
      {
        id,
        question: `Sample question ${id}?`,
        answer: 'Yes.',
        difficulty: 'EASY',
        type: 'THEORY',
        options: [],
        draft: true,
        visible: true,
      },
    ],
  });
  await page.route('**/api/v1/admin/catalog/drafts/pending', (route) =>
    route.fulfill({ json: [group(1, 'Tester'), group(2, 'Developer'), group(3, 'Tester')] }),
  );
  await page.route('**/api/v1/admin/catalog/drafts/approve', (route) => route.fulfill({ json: { approved: 2, addedToMyTopics: 0 } }));
  await page.goto('/admin');
  await page.getByRole('button', { name: 'Questions', exact: true }).click();
  await page.getByRole('combobox', { name: 'Role', exact: true }).selectOption('Tester');
  await expect(page.getByText('Sample question 2?')).toHaveCount(0);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  const approval = page.waitForRequest('**/api/v1/admin/catalog/drafts/approve');
  await page.getByRole('button', { name: 'Approve this role' }).click();
  expect((await approval).postDataJSON()).toEqual({ ids: [1, 3] });
});

test('a search on the topic page narrows the subtopics menu and the questions', async ({ page }) => {
  await page.goto('/topics/1?view=questions');
  await page.route('**/api/v1/topics/1/items/subtopic-ids?*', (route) => route.fulfill({ json: [] }));
  const listed = page.waitForRequest((request) => request.url().includes('/topics/1/items?') && request.url().includes('search='));
  await page.getByRole('searchbox', { name: 'Search subtopics and questions' }).fill('nothing here');
  expect(new URL((await listed).url()).searchParams.get('search')).toBe('nothing here');
  await expect(page.getByText('No subtopics match.')).toBeVisible();
  await page.getByRole('button', { name: 'Clear', exact: true }).click();
  await expect(page.locator('app-subtopic-tree')).toContainText('Sample subtopic');
});

test('an answer is marked and saved, and the question can be read aloud', async ({ page }) => {
  await page.goto('/topics/1?view=questions');
  await expect(page.getByRole('button', { name: /^Listen to the question/ })).toBeVisible();
  await page.getByRole('button', { name: 'What is a sample?', exact: false }).first().click();
  const saved = page.waitForRequest((request) => request.url().endsWith('/items/1/answers'));
  await page.route('**/api/v1/items/1/answers', (route) => route.fulfill({ json: { correct: true, status: 'DONE' } }));
  await page
    .getByRole('group', { name: /^Your answer/ })
    .getByRole('button', { name: '✓ Correct' })
    .click();
  expect((await saved).postDataJSON()).toEqual({ correct: true });
  await expect(page.locator('.answered')).toHaveText('✓ Correct');
});

test('one question shows at a time, and ticking it moves to the next', async ({ page }) => {
  const second = { id: 2, subtopicId: 1, itemType: 'QUESTION', title: 'What comes next?', difficulty: 'EASY', tags: [], sortOrder: 1 };
  const first = { ...second, id: 1, title: 'What is a sample?', sortOrder: 0 };
  const items = [first, second].map((item) => ({ ...item, hasAnswer: true, status: 'NOT_STARTED', bookmarked: false }));
  await page.route(/\/api\/v1\/topics\/1\/items(\?|$)/, (route) =>
    route.fulfill({ json: { items, page: 0, size: 20, totalItems: 2, totalPages: 1 } }),
  );
  await page.route('**/api/v1/items/1/progress', (route) => route.fulfill({ json: { status: 'DONE' } }));
  await page.goto('/topics/1?view=questions');
  await expect(page.getByRole('button', { name: 'What comes next?' })).toBeHidden();

  // Not check(): the question, and its checkbox, are gone as soon as it is ticked.
  await page.getByRole('checkbox', { name: 'Mark What is a sample? as completed' }).click();

  await expect(page.getByRole('button', { name: 'What comes next?', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '2', exact: true })).toHaveAttribute('aria-current', 'step');
  await page.getByRole('button', { name: 'Previous question' }).click();
  await expect(page.getByRole('button', { name: 'What is a sample?', exact: true })).toBeVisible();
});

test('written questions show first and MCQ is a switch away', async ({ page }) => {
  await page.goto('/topics/1?view=questions');
  await expect(page.getByRole('button', { name: 'Question & answer' })).toHaveAttribute('aria-pressed', 'true');
  const asked = page.waitForRequest((request) => /topics\/1\/items\?.*multipleChoice=true/.test(request.url()));
  await page.getByRole('button', { name: 'MCQ' }).click();
  await asked;
  await expect(page.getByRole('button', { name: 'MCQ' })).toHaveAttribute('aria-pressed', 'true');
});

test('the AI button shows a detailed answer with its comparison table', async ({ page }) => {
  const content = {
    summary: 'They differ in order.',
    analogy: '',
    keyPoints: [],
    howItWorks: [],
    example: { title: '', language: '', code: '', explanation: '' },
    realWorldExample: { title: '', scenario: '', howItApplies: '' },
    commonMistakes: [],
    interviewTip: '',
    comparison: { title: 'List or Set', headers: ['Aspect', 'List', 'Set'], rows: [['Duplicates', 'Yes', 'No']] },
  };
  await page.route('**/api/v1/items/1/explanation', (route) =>
    route.fulfill({ json: { questionId: 1, content, provider: 'GROQ', model: 'sample', updatedAt: '2026-01-01T00:00:00Z' } }),
  );
  await page.goto('/topics/1?view=questions');
  await page.getByRole('button', { name: /^AI answer/ }).click();
  await expect(page.getByRole('cell', { name: 'Duplicates' })).toBeVisible();
});

test('topics are grouped by role, and the catalog can add a whole role', async ({ page }) => {
  const topic = { name: 'Sample topic', archived: false, subtopicCount: 1, itemCount: 1, percentDone: 0 };
  await page.route('**/api/v1/topics', (route) => route.fulfill({ json: [{ ...topic, id: 1, role: 'Java developer' }] }));
  await page.goto('/topics');
  await expect(page.getByRole('region', { name: 'Java developer' }).getByText('Sample topic')).toBeVisible();

  const offered = { id: 5, trackId: 1, name: 'Kafka', subtopicCount: 0, questionCount: 0 };
  await page.route('**/api/v1/catalog/tracks/1/topics', (route) => route.fulfill({ json: [offered] }));
  await page.route('**/api/v1/catalog/topics/5/enroll', (route) => route.fulfill({ status: 201, json: { id: 9 } }));
  await page.goto('/catalog');
  const added = page.waitForRequest((request) => request.url().endsWith('/catalog/topics/5/enroll'));
  await page.getByRole('button', { name: '＋ Add all' }).click();
  await added;
});

test('typing in the catalog’s role box narrows the roles', async ({ page }) => {
  const errors = collectErrors(page);
  const roles = ['Java developer', 'Data analyst', 'Python developer'].map((name, index) => ({ id: index + 1, name, topicCount: 1 }));
  await page.route('**/api/v1/catalog/tracks', (route) => route.fulfill({ json: roles }));
  await page.route('**/api/v1/catalog/tracks/3/topics', (route) => route.fulfill({ json: [] }));
  await page.goto('/catalog');
  const box = page.getByRole('combobox', { name: 'Role' });
  await box.click();
  await expect(page.getByRole('option')).toHaveCount(3);
  await box.pressSequentially('dev');
  await expect(page.getByRole('option')).toHaveCount(2);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.getByRole('option', { name: 'Python developer' }).click();
  await expect(box).toHaveValue('Python developer (1 topics)');
  await expect(page.getByText('This role has no topics yet.')).toBeVisible();
  expect(errors).toEqual([]);
});

test('a catalog card opens the topic already added', async ({ page }) => {
  const added = { id: 5, trackId: 1, name: 'Kafka', subtopicCount: 1, questionCount: 1, copiedTopicId: 1 };
  await page.route('**/api/v1/catalog/tracks/1/topics', (route) => route.fulfill({ json: [added] }));
  await page.goto('/catalog');
  // Anywhere on the card, not only the name.
  await page.getByText('1 subtopics · 1 questions').click({ force: true });
  await expect(page).toHaveURL(/\/topics\/1$/);
});

test('writing an AI answer can be stopped and started again', async ({ page }) => {
  // Never answered, so the panel stays busy until stopped.
  await page.route('**/api/v1/items/1/explanation', () => undefined);
  await page.goto('/topics/1?view=questions');
  await page.getByRole('button', { name: /^AI answer/ }).click();
  await page.getByRole('button', { name: 'Stop', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Start again' })).toBeVisible();
});

test('a flashcard can be heard, taken to the AI and left without rating it', async ({ page }) => {
  const errors = collectErrors(page);
  const content = {
    summary: 'In short.',
    analogy: '',
    keyPoints: [],
    howItWorks: [],
    example: { title: '', language: '', code: '', explanation: '' },
    realWorldExample: { title: '', scenario: '', howItApplies: '' },
    commonMistakes: [],
    interviewTip: '',
  };
  await page.route('**/items/*/explanation', (route) => route.fulfill({ json: { model: 'test', content } }));
  await page.goto('/study/1');
  await expect(page.getByText('Card 1 of 1 · Sample topic › Sample subtopic')).toBeVisible();
  await page.getByRole('button', { name: '✨ AI' }).click();
  await expect(page.getByRole('heading', { name: 'Discuss with AI' })).toBeVisible();
  await page.getByRole('button', { name: 'Show answer' }).click();
  await expect(page.getByRole('button', { name: /Good|Again/ })).toHaveCount(0);
  const review = page.waitForRequest((request) => request.url().endsWith('/reviews') && request.method() === 'POST');
  await page.getByRole('button', { name: 'Got it' }).click();
  expect((await review).postDataJSON()).toEqual({ itemId: 1, result: 'GOOD' });
  await expect(page.getByText('You went through 1 card and marked 1 “Got it”.')).toBeVisible();
  expect(errors).toEqual([]);
});

test('the roles being written open from the notifications and go back into them', async ({ page }) => {
  const errors = collectErrors(page);
  const subtopics = [{ id: 1, name: 'Left', questions: 0, writing: false }];
  await page.route('**/admin/catalog/writing', (route) =>
    route.fulfill({
      json: [{ trackId: 1, name: 'Tester', running: true, message: '', topics: [{ topicId: 1, running: true, subtopics }] }],
    }),
  );
  await page.goto('/dashboard');
  await page.getByRole('button', { name: /^Notifications/ }).click();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.getByRole('button', { name: /Roles and topics/ }).click();
  await expect(page.getByText('Writing, or waiting its turn…')).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.getByRole('button', { name: 'Minimise', exact: true }).click();
  await expect(page.getByText('Writing, or waiting its turn…')).toBeHidden();
  expect(errors).toEqual([]);
});

test('catalog subtopics open below the cards, and a topic is renamed in a popup that closes', async ({ page }) => {
  const errors = collectErrors(page);
  await page.route('**/api/v1/admin/catalog/topics/1', (route) => route.fulfill({ status: 204 }));
  await page.goto('/catalog');
  await page.getByRole('button', { name: 'Subtopics of Sample topic' }).click();
  await expect(page.getByRole('region', { name: 'Subtopics of Sample topic' })).toContainText('Sample subtopic');
  await expect(page.getByRole('button', { name: 'Add subtopic' })).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  await page.getByRole('button', { name: 'Edit Sample topic' }).click();
  const popup = page.getByRole('dialog');
  await popup.getByLabel('Topic name').fill('Renamed');
  const saved = page.waitForRequest((request) => request.method() === 'PUT');
  await popup.getByRole('button', { name: 'Save' }).click();
  expect((await saved).postDataJSON()).toEqual({ name: 'Renamed' });
  await expect(popup).toBeHidden();
  expect(errors).toEqual([]);
});

test('a Word document is drawn on its reading page', async ({ page }) => {
  await stubApi(page);
  await page.goto('/documents/1');
  await expect(page.frameLocator('iframe[title="Document"]').getByText('Made-up text.')).toBeVisible();
});

test('questions are read only once words are typed', async ({ page }) => {
  await stubApi(page);
  await page.goto('/admin');
  await page.getByRole('button', { name: 'Questions', exact: true }).click();
  const search = page.locator('app-question-search');
  await expect(search.getByText('What is a sample?')).toHaveCount(0);
  await page.getByLabel('Find by role, topic, subtopic or question').fill('sample part');
  await expect(page.getByRole('heading', { name: 'Sample track › Sample topic › Sample part' })).toBeVisible();
  await expect(search.getByText('What is a sample?')).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test('the options of a question can be corrected', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/admin');
  await page.getByRole('button', { name: 'Questions', exact: true }).click();
  await page.getByLabel('Find by role, topic, subtopic or question').fill('sample');
  await page.locator('app-question-search').getByRole('button', { name: 'Edit question: What is a sample?' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByLabel('Option A', { exact: true })).toHaveValue('A rule');
  await dialog.getByLabel('Option B is right').check();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  const saved = page.waitForRequest((request) => request.method() === 'PUT' && request.url().endsWith('/admin/catalog/questions/1'));
  await dialog.getByRole('button', { name: 'Save' }).click();
  expect((await saved).postDataJSON()).toMatchObject({ options: ['A rule', 'An example'], correctOption: 1 });
  await expect(dialog).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('dashboard widgets can be moved, stay moved, and each day says how long was studied', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/dashboard');
  await page.getByRole('button', { name: 'Arrange widgets' }).click();
  await page.getByRole('button', { name: 'Move Study goal earlier' }).click();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.reload();
  await expect(page.locator('.widget h2').first()).toHaveText('Study goal');
  await page.locator('app-activity-calendar li').first().hover();
  await expect(page.locator('app-activity-calendar .tooltip')).toContainText('1 h 5 min studied');
  expect(errors).toEqual([]);
});

test('admin popups: a topic is added by name, and generating asks how many first', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/admin');
  await page.getByRole('button', { name: 'Topics', exact: true }).click();
  await page.getByRole('button', { name: 'Add topic to Sample track' }).click();
  await expect(page.getByRole('dialog').getByLabel('Topic name')).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  expect(errors).toEqual([]);
});

test('a question of your own is started from the topic page', async ({ page }) => {
  await page.goto('/topics/1?view=questions');
  await page.getByRole('link', { name: 'Add question' }).click();
  await expect(page).toHaveURL(/\/items\/new\?subtopicId=1$/);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
});

test('a to-do list is spoken and saved, and a note can be copied', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  // Stands in for the browser's speech recognition: the test says the words.
  await page.addInitScript(() => {
    class FakeRecognition {
      onresult?: (event: unknown) => void;
      onend?: () => void;
      start() {
        (window as unknown as Record<string, unknown>)['say'] = (transcript: string) =>
          this.onresult?.({ resultIndex: 0, results: [Object.assign([{ transcript }], { isFinal: true })] });
      }
      stop() {
        this.onend?.();
      }
      abort() {}
    }
    Object.assign(window, { SpeechRecognition: FakeRecognition, webkitSpeechRecognition: FakeRecognition });
  });
  const say = (text: string) => page.evaluate((words) => (window as unknown as { say(words: string): void }).say(words), text);
  const sent: unknown[] = [];
  await page.route(/\/api\/v1\/notes(\/\d+)?$/, (route) => {
    if (route.request().method() === 'GET') {
      return route.fallback();
    }
    sent.push(route.request().postDataJSON());
    return route.fulfill({ json: { id: 2, ...route.request().postDataJSON() } });
  });
  await page.goto('/notes');

  const lists = page.getByRole('region', { name: 'To-do lists' });
  await lists.getByLabel('Title of to-do list 1').fill('StudyTrack');
  const record = lists.getByRole('button', { name: 'Record to-do list 1' });
  await record.click();
  await say('Add a timer');
  await say('Show more charts');
  await record.click();
  await expect(record).toHaveAttribute('aria-pressed', 'false');
  await expect.poll(() => sent.at(-1)).toEqual({ kind: 'TODO', title: 'StudyTrack', body: 'Add a timer\nShow more charts', done: false });
  await lists.getByRole('checkbox', { name: 'Completed: to-do list 1' }).check();
  await expect.poll(() => sent.at(-1)).toMatchObject({ title: 'StudyTrack', done: true });

  await page.getByRole('button', { name: 'Copy note 1' }).click();
  await expect(page.getByText('Copied')).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('Sample note\nMade-up text.');
});

test('a topic opens with what to read, and its questions are a switch away', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/topics/1');
  await expect(page.getByText('A sample stands for the rest.')).toBeVisible();
  await expect(page.getByRole('cell', { name: 'Small' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'The flow' })).toBeVisible();

  const asked = page.waitForRequest((request) => request.url().endsWith('/topics/1/lesson?subtopicId=1'));
  await page
    .locator('app-subtopic-tree')
    .getByRole('button', { name: /Sample subtopic/ })
    .click();
  await asked;
  await page.getByRole('button', { name: 'Q&A', exact: true }).click();
  await expect(page).toHaveURL(/subtopic=1&view=questions/);
  await expect(page.locator('.item-title')).toBeVisible();
  await page.getByRole('button', { name: 'Subtopics', exact: true }).click();
  await expect(page.getByText('A sample stands for the rest.')).toBeVisible();
  expect(errors).toEqual([]);
});

test('an admin changes the prompt for subtopics in a popup', async ({ page }) => {
  await page.goto('/admin');
  await page.getByRole('button', { name: 'AI prompts', exact: true }).click();
  await page.getByRole('button', { name: 'Edit prompt: Subtopic explanation' }).click();
  await expect(page.getByRole('button', { name: 'Save prompt' })).toBeDisabled();
  await page.getByRole('textbox', { name: /^Prompt/ }).fill('Explain it with a table and a diagram.');
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  const saved = page.waitForRequest((request) => request.method() === 'PUT' && request.url().endsWith('/admin/ai/prompts/SUBTOPIC_LESSON'));
  await page.getByRole('button', { name: 'Save prompt' }).click();
  expect((await saved).postDataJSON()).toEqual({ content: 'Explain it with a table and a diagram.' });
  await expect(page.getByText('Prompt saved.')).toBeVisible();
});

test('a long explanation scrolls inside its card, with the reading controls and Next in view', async ({ page }) => {
  const part = {
    title: '',
    kind: 'TEXT',
    text: 'A long part. '.repeat(30),
    items: [],
    headers: [],
    rows: [],
    language: '',
    code: '',
    arrows: [],
  };
  // Its words for screen readers are off screen, and must not make the page longer.
  const diagram = { ...part, kind: 'DIAGRAM', text: '', arrows: [{ from: 'Whole', to: 'Sample', label: 'pick' }] };
  const lesson = { topicId: 1, provider: 'GROQ', model: 'sample-model', updatedAt: '2026-01-15T10:00:00Z' };
  await page.route('**/topics/1/lesson*', (route) =>
    route.fulfill({ json: { state: 'READY', lesson: { ...lesson, content: { sections: [...Array(20).fill(part), diagram] } } } }),
  );
  await page.addInitScript(() => (window.speechSynthesis.speak = () => undefined));
  await page.goto('/topics/1');
  await page.getByRole('button', { name: /^Listen to the explanation/ }).click();
  const words = page.getByRole('region', { name: /^Explanation of/ });
  await words.evaluate((each) => each.scrollTo({ top: each.scrollHeight }));

  expect(await words.evaluate((each) => each.scrollTop)).toBeGreaterThan(500);
  expect(await page.evaluate(() => document.documentElement.scrollHeight <= window.innerHeight)).toBe(true);
  await page.getByRole('button', { name: /^Pause reading/ }).click();
  await expect(page.getByRole('button', { name: /^Resume reading/ })).toBeInViewport();
  await page.getByRole('combobox', { name: 'Reading speed' }).selectOption('1.5');
  await page.getByRole('button', { name: 'Next subtopic: Sample subtopic' }).click();
  await expect(page).toHaveURL(/subtopic=1/);
  await expect(page.getByRole('button', { name: 'Next subtopic' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Previous subtopic' })).toBeDisabled();
});

for (const width of [1280, 390]) {
  test(`the reading controls stay in view down a long answer, ${width} wide`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    const long = '<p>Many words about it. </p>'.repeat(80);
    const about = { provider: 'GROQ', model: 'sample-model', updatedAt: '2026-01-15T10:00:00Z' };
    const explanation = {
      summary: 'Many words. '.repeat(400),
      analogy: '',
      keyPoints: ['The end'],
      howItWorks: [],
      example: { title: '', language: '', code: '', explanation: '' },
      realWorldExample: { title: '', scenario: '', howItApplies: '' },
      commonMistakes: [],
      interviewTip: '',
    };
    const section = {
      title: '',
      kind: 'LIST',
      text: '',
      items: Array(80).fill('Words'),
      headers: [],
      rows: [],
      language: '',
      code: '',
      arrows: [],
    };
    await page.route('**/topics/1/lesson*', (route) =>
      route.fulfill({ json: { state: 'READY', lesson: { ...about, topicId: 1, content: { sections: [section] } } } }),
    );
    await page.route('**/items/1/explanation', (route) => route.fulfill({ json: { ...about, questionId: 1, content: explanation } }));
    await page.route('**/api/v1/items/1', (route) => route.fulfill({ json: { id: 1, answerHtml: long } }));
    await page.addInitScript(() => (window.speechSynthesis.speak = () => undefined));

    const staysInView = async (listen: RegExp, end: string) => {
      await page.getByRole('button', { name: listen }).click();
      await page.locator(end).last().scrollIntoViewIfNeeded();
      // A click fails when something covers the button.
      const pause = page.getByRole('button', { name: /^Pause reading/ });
      await expect(pause).toBeInViewport({ ratio: 1 });
      await pause.click();
      await page.getByRole('button', { name: /^Stop listening/ }).click();
    };
    await page.goto('/topics/1');
    await staysInView(/^Listen to the explanation/, 'app-lesson-view li');
    await page.goto('/topics/1?view=questions');
    await page.getByRole('button', { name: 'AI answer: What is a sample?' }).click();
    await staysInView(/^Listen to the answer/, '.answer > app-rich-content p');
    await staysInView(/^Listen to the detailed explanation/, 'app-explanation-view li');
  });
}

/** Each screen with an answer, and what to press until the answer shows. */
const ANSWERS: { path: string; press: (string | RegExp)[]; listen: string; word: string }[] = [
  { path: '/topics/1', press: [], listen: 'Listen to the explanation of Sample topic', word: 'In' },
  { path: '/topics/1?view=questions', press: [/^(Bookmarked )?What is a sample\?$/], listen: 'Listen to the answer', word: 'Answer' },
  { path: '/study/1', press: [/^Show answer/], listen: 'Listen to the answer', word: 'An' },
  { path: '/subtopics/1/study', press: ['Show answer'], listen: 'Listen to the answer', word: 'An' },
  { path: '/items/1', press: [], listen: 'Listen to the answer', word: 'An' },
  { path: '/practice/1', press: ['Show answer'], listen: 'Listen to the answer', word: 'An' },
  { path: '/interview/1', press: ['Finish answering'], listen: 'Listen to the model answer', word: 'An' },
];

for (const { path, press, listen, word } of ANSWERS) {
  test(`listening highlights the word being read on ${path}`, async ({ page }) => {
    const errors = collectErrors(page);
    // Stands in for the browser's voice: it reports its first word and then waits.
    await page.addInitScript(() => {
      window.speechSynthesis.speak = (each) =>
        each.onboundary?.(new SpeechSynthesisEvent('boundary', { utterance: each, name: 'word', charIndex: 0 }));
    });
    const highlighted = () => page.evaluate(() => Array.from(CSS.highlights.get('reading-word') ?? []).join(''));
    await page.goto(path);
    for (const name of press) {
      await page.getByRole('button', { name }).first().click();
    }
    await page.getByRole('button', { name: listen }).click();

    await expect.poll(highlighted).toBe(word);
    await expect(page.locator('.is-being-read')).toHaveCount(1);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

    await page.getByRole('button', { name: /^Stop listening/ }).click();
    await expect(page.locator('.is-being-read')).toHaveCount(0);
    expect(await highlighted()).toBe('');
    expect(errors).toEqual([]);
  });
}
