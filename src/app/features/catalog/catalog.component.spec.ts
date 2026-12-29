import { TestBed } from '@angular/core/testing';
import { ToastService } from '../../core/services/toast.service';
import { TestPage, openPage } from '../../../testing/page';
import { CatalogComponent } from './catalog.component';

const tracks = [
  { id: 1, name: 'Backend', topicCount: 2 },
  { id: 2, name: 'Frontend', topicCount: 1 },
];
const topic = (id: number, name: string, copiedTopicId?: number) => ({
  id,
  trackId: 2,
  name,
  subtopicCount: 3,
  questionCount: 9,
  copiedTopicId,
});

type Page = TestPage<CatalogComponent>;

async function open(admin: boolean, topics: object[]): Promise<Page> {
  const page = await openPage(CatalogComponent);
  await page.answer('GET', '/users/me', { id: 1, displayName: 'Tester', admin });
  await page.answer('GET', '/catalog/roles', [{ id: 9, name: 'Data', topicCount: 0, ready: false }]);
  await page.answer('GET', '/catalog/tracks', tracks);
  await page.answer('GET', '/catalog/preferred-roles', [2, 9]);
  await page.answer('GET', '/catalog/tracks/2/topics', topics);
  return page;
}

const toasts = () =>
  TestBed.inject(ToastService)
    .toasts()
    .map((toast) => toast.message);

const roleBox = (page: Page) => page.element.querySelector<HTMLInputElement>('[role="combobox"]:not(dialog *)')!;
const roleGroups = (page: Page) =>
  Array.from(page.element.querySelectorAll('app-role-select [role="group"]'), (group) => [
    group.getAttribute('aria-label'),
    ...Array.from(group.querySelectorAll('[role="option"]'), (option) => option.textContent!.trim()),
  ]);
async function press(page: Page, key: string): Promise<void> {
  roleBox(page).dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  await page.settle();
}

describe('CatalogComponent', () => {
  it('opens on the user’s own role and names one awaiting approval', async () => {
    const page = await open(false, [topic(21, 'CSS')]);

    expect(roleBox(page).value).toBe('Frontend (1 topics)');
    roleBox(page).click();
    await page.settle();
    expect(roleGroups(page)).toEqual([
      ['Your roles', 'Frontend (1 topics)', 'Data (awaiting approval)'],
      ['Other roles', 'Backend (2 topics)'],
    ]);
    expect(page.text).toContain('3 subtopics · 9 questions');
    expect(page.element.querySelector('.role-row .btn-success')!.textContent).not.toContain('Add topic');
    expect(page.find('Delete CSS')).toBeUndefined();
  });

  it('says why the catalog could not be loaded and tries again', async () => {
    const page = await openPage(CatalogComponent);
    await page.answer('GET', '/catalog/preferred-roles', []);
    await page.fail('GET', '/catalog/tracks', 503);
    expect(page.text).toContain('Could not load the catalog.');

    await page.click('Retry');
    await page.answer('GET', '/catalog/preferred-roles', []);
    await page.answer('GET', '/catalog/tracks', []);
    expect(page.text).toContain('The catalog is empty.');
  });

  it('adds a topic and removes it again', async () => {
    const page = await open(false, [topic(21, 'CSS')]);

    await page.click('Add to my topics: CSS');
    await page.answer('POST', '/catalog/topics/21/enroll', { id: 70, name: 'CSS', subtopicCount: 3, itemCount: 9 });
    expect(page.control<HTMLAnchorElement>('📘 CSS').getAttribute('href')).toBe('/topics/70');

    await page.click('Remove from my topics: CSS');
    await page.answer('POST', '/topics/70/remove', { id: 70 });
    expect(page.find('Add to my topics: CSS')).toBeDefined();
    expect(toasts()).toEqual(['“CSS” added with 3 subtopics and 9 questions.', '“CSS” removed from your topics. Your progress is kept.']);
  });

  it('adds all topics one after another and counts those that failed', async () => {
    const page = await open(false, [topic(21, 'CSS'), topic(22, 'HTML'), topic(23, 'RxJS', 73)]);

    await page.click('＋ Add all');
    expect(page.requests('POST', '/catalog/topics/22/enroll')).toHaveLength(0);
    await page.fail('POST', '/catalog/topics/21/enroll', 409);
    await page.answer('POST', '/catalog/topics/22/enroll', { id: 72 });
    await page.answer('GET', '/catalog/tracks/2/topics', [topic(21, 'CSS')]);

    expect(toasts()).toEqual(['1 topics added.', '1 could not be added; you may already have a topic of that name.']);
  });

  it('shows another role’s topics when it is chosen', async () => {
    const page = await open(false, [topic(21, 'CSS')]);
    await page.type(roleBox(page), 'back');
    expect(roleGroups(page)).toEqual([['Other roles', 'Backend (2 topics)']]);
    await press(page, 'Enter');
    expect(roleBox(page).value).toBe('Backend (2 topics)');
    await page.answer('GET', '/catalog/tracks/1/topics', []);

    expect(page.text).toContain('This role has no topics yet.');
  });

  it('keeps the role when what is typed matches none, or one that awaits approval', async () => {
    const page = await open(false, [topic(21, 'CSS')]);
    await page.type(roleBox(page), 'nothing like it');
    expect(page.text).toContain('No role matches.');
    await press(page, 'Enter');
    await press(page, 'Escape');
    expect(roleBox(page).value).toBe('Frontend (1 topics)');

    await page.type(roleBox(page), 'data');
    page.element.querySelector<HTMLElement>('app-role-select [role="option"]')!.click();
    await press(page, 'Enter');
    await press(page, 'Escape');
    expect(roleBox(page).value).toBe('Frontend (1 topics)');
  });

  it('moves through the roles with the arrow keys', async () => {
    const page = await open(false, [topic(21, 'CSS')]);
    await press(page, 'ArrowDown');
    await press(page, 'ArrowDown');
    await press(page, 'Enter');
    await page.answer('GET', '/catalog/tracks/1/topics', []);
    expect(roleBox(page).value).toBe('Backend (2 topics)');
  });

  it('lets an admin rename and delete a topic', async () => {
    const page = await open(true, [topic(21, 'CSS')]);

    await page.click('Edit CSS');
    const name = page.element.querySelector<HTMLInputElement>('app-name-dialog input')!;
    expect(name.value).toBe('CSS');
    await page.type(name, 'CSS 3');
    await page.click('Save');
    expect((await page.answer('PUT', '/admin/catalog/topics/21', null)).request.body).toEqual({ name: 'CSS 3' });
    await page.answer('GET', '/catalog/tracks/2/topics', [topic(21, 'CSS 3')]);

    await page.click('Delete CSS 3');
    page.element.querySelector<HTMLButtonElement>('app-confirm-dialog .btn-danger')!.click();
    await page.answer('DELETE', '/admin/catalog/topics/21', null);
    await page.answer('GET', '/catalog/tracks/2/topics', []);
    expect(toasts()).toEqual(['Topic name saved.', '“CSS 3” deleted from the catalog.']);
  });

  it('brings the catalog’s new questions into the user’s copy', async () => {
    const page = await open(false, [topic(21, 'CSS', 70)]);
    await page.click('Get new questions for CSS');
    await page.answer('POST', '/catalog/topics/21/sync', { added: 4, skipped: 1 });

    expect(toasts()).toEqual(['4 new questions added to “CSS”; 1 have no matching subtopic.']);
  });
});
