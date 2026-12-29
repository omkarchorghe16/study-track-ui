import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { ToastService } from '../../core/services/toast.service';
import { TestPage, openPage } from '../../../testing/page';
import { TopicDetailComponent } from './topic-detail.component';

const counts = { easy: 3, easyDone: 0, medium: 0, mediumDone: 0, hard: 0, hardDone: 0 };
const topic = {
  id: 2,
  name: 'Java',
  itemCount: 3,
  doneItemCount: 0,
  learningItemCount: 0,
  percentDone: 0,
  subtopicCount: 1,
  completedSubtopicCount: 0,
};
const tree = [{ id: 5, name: 'Collections', sortOrder: 0, totalItemCount: 3, totalDoneCount: 0, difficultyCounts: counts, children: [] }];
const question = (id: number, more: object = {}) => ({
  id,
  subtopicId: 5,
  itemType: 'QUESTION',
  title: `Question ${id}?`,
  difficulty: 'EASY',
  tags: [],
  sortOrder: id,
  hasAnswer: true,
  status: 'NOT_STARTED',
  bookmarked: false,
  ...more,
});
const pageOf = (ids: number[], page = 0, totalItems = ids.length, more: object = {}) => ({
  items: ids.map((id) => question(id, more)),
  page,
  size: 20,
  totalItems,
  totalPages: Math.ceil(totalItems / 20),
});

type Page = TestPage<TopicDetailComponent>;

/** The topic with three questions, carrying on at the second. */
async function open(admin = false, inputs: Record<string, unknown> = {}): Promise<Page> {
  const page = await openPage(TopicDetailComponent, { id: '2', view: 'questions', ...inputs });
  await page.answer('GET', '/users/me', { id: 1, displayName: 'Tester', admin });
  await answerTopic(page);
  return page;
}

async function answerTopic(page: Page): Promise<void> {
  await page.answer('GET', '/topics/2', topic);
  await page.answer('GET', '/topics/2/subtopics', tree);
}

async function openAtSecond(admin = false): Promise<Page> {
  const page = await open(admin);
  await page.answer('GET', '/topics/2/items/next', { itemId: 12, position: 1 });
  await page.answer('GET', '/topics/2/items', pageOf([11, 12, 13]));
  return page;
}

const heading = (page: Page) => page.element.querySelector('.item-title')?.textContent?.trim();
const select = (page: Page, name: string) => page.element.querySelector<HTMLSelectElement>(`select[name=${name}]`)!;

describe('TopicDetailComponent', () => {
  it('opens at the first question not answered yet', async () => {
    const page = await openAtSecond();

    expect(heading(page)).toContain('Question 12?');
    expect(page.text).not.toContain('Continue here');
    expect(page.text).toContain('0 of 3 items done (0%)');
  });

  it('starts at the top when it is not known where to carry on', async () => {
    const page = await open();
    await page.fail('GET', '/topics/2/items/next', 500);
    await page.answer('GET', '/topics/2/items', pageOf([11, 12]));

    expect(heading(page)).toContain('Question 11?');
  });

  it('shows why the topic or its questions could not be loaded', async () => {
    const page = await openPage(TopicDetailComponent, { id: '2', view: 'questions' });
    await page.fail('GET', '/topics/2', 404, 'Topic 2 not found');
    await page.answer('GET', '/topics/2/items/next', { itemId: null, position: null });
    await page.fail('GET', '/topics/2/items', 500);

    expect(page.text).toContain('Could not load this topic. Topic 2 not found.');
    expect(page.text).toContain('Could not load the items.');
  });

  it('moves between questions and on to the next page', async () => {
    const page = await open();
    await page.answer('GET', '/topics/2/items/next', { itemId: 20, position: 19 });
    const first = Array.from({ length: 20 }, (_, index) => index + 1);
    await page.answer('GET', '/topics/2/items', pageOf(first, 0, 21));
    expect(heading(page)).toContain('Question 20?');

    await page.click('Next question');
    const next = await page.answer('GET', '/topics/2/items', pageOf([21], 1, 21));
    expect(next.request.params.get('page')).toBe('1');
    expect(heading(page)).toContain('Question 21?');
    expect(page.control('Next question').disabled).toBe(true);

    await page.click('Previous question');
    await page.answer('GET', '/topics/2/items', pageOf(first, 0, 21));
    expect(heading(page)).toContain('Question 20?');
  });

  it('filters from the first page, and clears the filters again', async () => {
    const page = await openAtSecond();

    const status = select(page, 'status');
    await page.type(status, status.options[3].value);
    const filtered = await page.answer('GET', '/topics/2/items', pageOf([]));
    expect(filtered.request.params.get('status')).toBe('DONE');
    expect(page.text).toContain('No questions match.');

    await page.click('Clear');
    const cleared = await page.answer('GET', '/topics/2/items', pageOf([11, 12]));
    expect(cleared.request.params.has('status')).toBe(false);
    expect(select(page, 'status').selectedIndex).toBe(0);
    expect(page.find('Clear')).toBeUndefined();
  });

  it('searches the questions and shows only the subtopics found', async () => {
    const page = await openPage(TopicDetailComponent, { id: '2', view: 'questions' });
    await page.answer('GET', '/topics/2', topic);
    const node = (id: number, name: string, children: object[] = []) => ({ ...tree[0], id, name, children });
    await page.answer('GET', '/topics/2/subtopics', [
      node(5, 'Collections', [node(6, 'Maps'), node(7, 'Lists')]),
      node(8, 'Threads'),
      node(9, 'Safe resize'),
    ]);
    await page.answer('GET', '/topics/2/items/next', { itemId: 11, position: 0 });
    await page.answer('GET', '/topics/2/items', pageOf([11, 12, 13]));
    const names = () => Array.from(page.element.querySelectorAll('.name-text')).map((each) => each.textContent!.trim());

    const search = page.control<HTMLInputElement>('Search subtopics and questions');
    search.value = 'resize safe';
    search.dispatchEvent(new Event('input'));
    await new Promise((resolve) => setTimeout(resolve, 350));
    const found = await page.answer('GET', '/topics/2/items/subtopic-ids', [6]);
    expect(found.request.params.get('search')).toBe('resize safe');
    const listed = await page.answer('GET', '/topics/2/items', pageOf([12]));
    expect(listed.request.params.get('search')).toBe('resize safe');

    // Maps by its question, with Collections above it; the last by its own name.
    expect(names()).toEqual(['Collections', 'Maps', 'Safe resize']);
    expect(heading(page)).toContain('Question 12?');

    await page.click('Clear');
    await page.answer('GET', '/topics/2/items', pageOf([11, 12, 13]));
    expect(names()).toHaveLength(5);
    expect(search.value).toBe('');
  });

  it('ignores an answer that a later request replaced', async () => {
    const page = await openAtSecond();
    const difficulty = select(page, 'difficulty');
    await page.type(difficulty, difficulty.options[1].value);
    await page.type(difficulty, difficulty.options[2].value);
    const [older, newer] = page.requests('GET', '/topics/2/items');

    newer.flush(pageOf([32]));
    older.flush(pageOf([31]));
    await page.settle();

    expect(heading(page)).toContain('Question 32?');
  });

  it('ticks a question, saves it as done and moves on', async () => {
    const page = await openAtSecond();
    const box = page.control<HTMLInputElement>('Mark Question 12? as completed');
    box.checked = true;
    box.dispatchEvent(new Event('change'));

    const saved = await page.answer('PATCH', '/items/12/progress', { status: 'DONE' });
    expect(saved.request.body).toEqual({ status: 'DONE' });
    await answerTopic(page);

    expect(heading(page)).toContain('Question 13?');
    expect(page.find('2, completed')).toBeDefined();
  });

  it('keeps the question and says so when ticking fails', async () => {
    const page = await openAtSecond();
    const box = page.control<HTMLInputElement>('Mark Question 12? as completed');
    box.checked = true;
    box.dispatchEvent(new Event('change'));
    await page.fail('PATCH', '/items/12/progress', 500);

    expect(heading(page)).toContain('Question 12?');
    expect(TestBed.inject(ToastService).toasts()[0].message).toContain('Could not save the completed mark.');
  });

  it('shows the answer once asked for and marks a wrong one', async () => {
    const page = await openAtSecond();
    page.element.querySelector<HTMLButtonElement>('.item-title')!.click();
    await page.answer('GET', '/items/12', { id: 12, answerHtml: '<p>Because.</p>', choices: [] });
    expect(page.text).toContain('Because.');

    await page.click('✗ Wrong');
    const sent = await page.answer('POST', '/items/12/answers', { correct: false, status: 'LEARNING' });
    expect(sent.request.body).toEqual({ correct: false });
    expect(heading(page)).toContain('Question 12?');
    expect(page.find('2, answered wrong')).toBeDefined();

    // Closed and opened again, the answer is not read twice.
    page.element.querySelector<HTMLButtonElement>('.item-title')!.click();
    await page.settle();
    expect(page.text).not.toContain('Because.');
    page.element.querySelector<HTMLButtonElement>('.item-title')!.click();
    await page.settle();
    expect(page.requests('GET', '/items/12')).toHaveLength(0);
    expect(page.text).toContain('Because.');
  });

  it('opens a multiple choice question at once and hides its answer until picked', async () => {
    const page = await openAtSecond();
    await page.click('MCQ');
    const next = await page.answer('GET', '/topics/2/items/next', { itemId: 41, position: 0 });
    expect(next.request.params.get('multipleChoice')).toBe('true');
    await page.answer('GET', '/topics/2/items', pageOf([41]));
    await page.answer('GET', '/items/41', { id: 41, answerHtml: '<p>It is B.</p>', choices: ['A', 'B'], correctOption: 1 });

    expect(page.element.querySelector('app-choice-list')).not.toBeNull();
    expect(page.text).not.toContain('It is B.');
    expect(page.find('AI answer: Question 41?')).toBeUndefined();
  });

  it('shows the AI answer under the answer, and closes it again', async () => {
    const page = await openAtSecond();
    await page.click('AI answer: Question 12?');
    await page.answer('GET', '/items/12', { id: 12, answerHtml: '<p>Because.</p>' });
    expect(page.requests('GET', '/items/12/explanation')).toHaveLength(1);

    await page.click('AI answer: Question 12?');
    expect(page.element.querySelector('app-explanation-panel')).toBeNull();
    expect(page.text).toContain('Because.');
  });

  it('lets only an admin delete a question', async () => {
    expect((await openAtSecond()).find('Delete Question 12?')).toBeUndefined();
    TestBed.resetTestingModule();

    const page = await openAtSecond(true);
    await page.click('Delete Question 12?');
    await page.click('Delete');
    await page.answer('DELETE', '/items/12', null);
    await answerTopic(page);
    await page.answer('GET', '/topics/2/items', pageOf([11, 13]));

    expect(heading(page)).toContain('Question 13?');
    expect(TestBed.inject(ToastService).toasts()[0].message).toBe('“Question 12?” deleted.');
  });

  it('links to writing a question of your own, in the subtopic on screen', async () => {
    const page = await openAtSecond();

    expect(page.control<HTMLAnchorElement>('Add question').getAttribute('href')).toBe('/items/new?subtopicId=5');
  });

  it('keeps the picked subtopic in the address and remembers it', async () => {
    const page = await openAtSecond();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    Array.from(page.element.querySelectorAll<HTMLButtonElement>('app-subtopic-tree button'))
      .find((each) => each.textContent!.includes('Collections'))!
      .click();

    expect(navigate).toHaveBeenCalledWith([], { queryParams: { subtopic: 5 }, queryParamsHandling: 'merge', replaceUrl: true });
    expect(page.requests('PUT', '/sessions')[0].request.body).toEqual({ topicId: 2, subtopicId: 5, itemId: null });
  });

  it('shows a subtopic’s questions with those below it', async () => {
    const page = await open(false, { subtopic: '5' });
    const next = await page.answer('GET', '/topics/2/items/next', { itemId: 11, position: 0 });
    expect(next.request.params.get('subtopicId')).toBe('5');
    const listed = await page.answer('GET', '/subtopics/5/items', pageOf([11]));

    expect(listed.request.params.get('includeSubtopics')).toBe('true');
    expect(page.element.querySelector('.breadcrumbs strong')!.textContent).toBe('Collections');
  });

  it('starts with what to read about the picked subtopic, without its questions', async () => {
    const page = await openPage(TopicDetailComponent, { id: '2', subtopic: '5' });
    await page.answer('GET', '/topics/2', topic);
    expect(page.requests('GET', '/topics/2/lesson')).toHaveLength(0);
    await page.answer('GET', '/topics/2/subtopics', tree);
    const asked = await page.answer('GET', '/topics/2/lesson', { state: 'NONE' });

    expect(asked.request.params.get('subtopicId')).toBe('5');
    expect(page.control('Subtopics').getAttribute('aria-pressed')).toBe('true');
    expect(page.element.querySelector('#items-heading')!.textContent!.trim()).toBe('Collections');
    expect(page.find('Search YouTube for Java Collections (opens in a new tab)')).toBeDefined();
    expect(page.find('Explain with AI: Collections')).toBeDefined();
    expect(page.element.querySelector('form.filters')).toBeNull();
  });

  it('shows the whole topic when no subtopic is picked', async () => {
    const page = await openPage(TopicDetailComponent, { id: '2' });
    await answerTopic(page);
    const asked = await page.answer('GET', '/topics/2/lesson', { state: 'NONE' });

    expect(asked.request.params.has('subtopicId')).toBe(false);
    expect(page.find('Explain with AI: Java')).toBeDefined();
  });

  it('goes through the subtopics of the menu, whatever their depth, and back', async () => {
    const page = await openPage(TopicDetailComponent, { id: '2' });
    const node = (id: number, name: string, children: object[] = []) => ({ ...tree[0], id, name, children });
    await page.answer('GET', '/topics/2', topic);
    await page.answer('GET', '/topics/2/subtopics', [node(5, 'Collections', [node(6, 'Maps')]), node(8, 'Threads')]);
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    expect(page.element.querySelector('.all-items')!.textContent!.trim()).toBe('Java');
    expect(page.control('Previous subtopic').disabled).toBe(true);

    for (const [name, id] of [
      ['Next subtopic: Collections', 5],
      ['Next subtopic: Maps', 6],
      ['Next subtopic: Threads', 8],
      ['Previous subtopic: Maps', 6],
      ['Previous subtopic: Collections', 5],
    ]) {
      await page.click(`${name}`);
      expect(navigate).toHaveBeenLastCalledWith([], expect.objectContaining({ queryParams: { subtopic: id } }));
      page.fixture.componentRef.setInput('subtopic', id);
      await page.settle();
    }
    expect(page.control('Previous subtopic').disabled).toBe(true);
    page.fixture.componentRef.setInput('subtopic', 8);
    await page.settle();
    expect(page.control('Next subtopic').disabled).toBe(true);
  });

  it('keeps the chosen view in the address', async () => {
    const page = await open();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    await page.click('Q&A');
    expect(navigate).toHaveBeenLastCalledWith([], { queryParams: { view: 'questions' }, queryParamsHandling: 'merge', replaceUrl: true });
    await page.click('Subtopics');
    expect(navigate).toHaveBeenLastCalledWith([], { queryParams: { view: null }, queryParamsHandling: 'merge', replaceUrl: true });
  });
});
