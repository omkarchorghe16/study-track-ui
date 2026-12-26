import { TestPage, openPage } from '../../../testing/page';
import { DashboardComponent } from './dashboard.component';

const topic = (id: number, more: object = {}) => ({
  id,
  name: `Topic ${id}`,
  archived: false,
  subtopicCount: 1,
  completedSubtopicCount: 0,
  itemCount: 10,
  doneItemCount: 5,
  learningItemCount: 1,
  percentDone: 50,
  dueCount: 0,
  newCount: 0,
  ...more,
});
const stats = {
  totalItems: 10,
  doneItems: 5,
  learningItems: 1,
  notStartedItems: 4,
  percentDone: 50,
  totalSubtopics: 1,
  completedSubtopics: 0,
  dueToday: 2,
  newItems: 1,
  reviewsToday: 0,
  currentStreakDays: 3,
  longestStreakDays: 1,
  topics: [topic(1, { dueCount: 2, newCount: 1 }), topic(2), topic(3, { archived: true, dueCount: 9 })],
  reviewsPerDay: [{ date: '2026-01-15', reviewCount: 2, studySeconds: 60 }],
};

async function open(overview: object, recent: object[] = []): Promise<TestPage<DashboardComponent>> {
  const page = await openPage(DashboardComponent);
  await page.answer('GET', '/stats/overview', overview);
  await page.answer('GET', '/sessions/recent', recent);
  return page;
}

describe('DashboardComponent', () => {
  beforeEach(() => localStorage.clear());

  it('shows the progress, where to continue and which topics have cards', async () => {
    const page = await open(stats, [{ topicId: 1, topicName: 'Topic 1', subtopicId: 4, subtopicName: 'Basics', updatedAt: '' }]);

    expect(page.text).toContain('0 reviewed today · best streak 1 day');
    expect(page.control<HTMLAnchorElement>('Continue Topic 1').getAttribute('href')).toBe('/topics/1?subtopic=4');
    expect(page.find('Flashcards 3 for Topic 1: 2 due, 1 new')).toBeDefined();
    expect(page.element.querySelectorAll('.topics-card li')).toHaveLength(2);
    expect(page.text).not.toContain('Topic 3');
  });

  it('points a new user at the catalog', async () => {
    const page = await open({ ...stats, topics: [], totalItems: 0 });
    expect(page.text).toContain('Add topics from the Catalog.');
  });

  it('says so when the topics have no questions yet', async () => {
    const page = await open({ ...stats, totalItems: 0 });
    expect(page.text).toContain('Nothing to track yet.');
  });

  it('shows why the progress could not be loaded and reads it again', async () => {
    const page = await openPage(DashboardComponent);
    await page.answer('GET', '/sessions/recent', []);
    await page.fail('GET', '/stats/overview', 500);
    expect(page.text).toContain('Could not load your progress.');

    await page.click('Retry');
    await page.answer('GET', '/stats/overview', stats);
    await page.answer('GET', '/sessions/recent', []);
    expect(page.text).toContain('Overall progress');
  });

  it('moves a widget and remembers the order', async () => {
    const page = await open(stats);
    const order = () => Array.from(page.element.querySelectorAll('.widget'), (each) => each.className.match(/widget-\w+/)![0]);
    const before = order();

    await page.click('Arrange widgets');
    page.element.querySelectorAll<HTMLButtonElement>('.move button')[1].click();
    await page.settle();

    expect(order()).toEqual([before[1], before[0], ...before.slice(2)]);
    expect(localStorage.length).toBe(1);
  });
});
