import { openPage } from '../../../testing/page';
import { ImportComponent } from './import.component';

const job = (changes: object = {}) => ({
  id: 7,
  topicId: 1,
  fileName: 'notes.docx',
  fileType: 'DOCX',
  status: 'READY_FOR_REVIEW',
  totalChunks: 2,
  processedChunks: 2,
  failedChunks: 0,
  percentComplete: 100,
  inputTokens: 10,
  outputTokens: 20,
  candidates: { total: 2, open: 1, approved: 1, rejected: 0, duplicates: 0 },
  createdAt: '2026-01-15T10:00:00Z',
  updatedAt: '2026-01-15T10:00:00Z',
  ...changes,
});
const candidate = (id: number, changes: object = {}) => ({
  id,
  chunkIndex: 0,
  status: 'APPROVED',
  itemType: 'QUESTION',
  title: `Question ${id}`,
  questionHtml: `<p>Question ${id}</p>`,
  answerHtml: `<p>Answer ${id}</p>`,
  tags: [],
  imageIds: [],
  ...changes,
});
const SAVED = candidate(1, { createdItemId: 11, questionStatus: 'NOT_STARTED' });
const OPEN = candidate(2, { status: 'PENDING', suggestedSubtopicPath: 'Maps > Sets' });

async function openJob(answer: object) {
  const page = await openPage(ImportComponent, { job: 7 });
  await vi.waitFor(() => page.answer('GET', '/imports/7', answer));
  return page;
}

async function openReview() {
  const page = await openJob(job());
  await page.answer('GET', '/imports/7/candidates', [SAVED, OPEN]);
  await page.answer('GET', '/topics/1/subtopics', []);
  return page;
}

describe('import page', () => {
  it('lists earlier imports with their topic, and a failed load can be tried again', async () => {
    const page = await openPage(ImportComponent);
    await page.answer('GET', '/topics', []);
    await page.fail('GET', '/imports', 500);
    expect(page.text).toContain('Could not load your topics and imports.');

    await page.click('Retry');
    await page.answer('GET', '/topics', [{ id: 1, name: 'Java' }]);
    await page.answer('GET', '/imports', [job()]);

    expect(page.text).toContain('notes.docx');
    expect(page.text).toContain('Java');
    expect(page.text).toContain('1 saved');
  });

  it('shows how far a running import is', async () => {
    const page = await openJob(job({ status: 'EXTRACTING', processedChunks: 1, percentComplete: 50 }));

    expect(page.text).toContain('1 of 2 parts');
    expect(page.requests('GET', '/imports/7/candidates')).toHaveLength(0);
  });

  it('says why an import failed', async () => {
    const page = await openJob(
      job({
        status: 'FAILED',
        errorMessage: 'Unreadable file',
        candidates: { total: 0, open: 0, approved: 0, rejected: 0, duplicates: 0 },
      }),
    );

    expect(page.text).toContain('Unreadable file');
  });

  it('opens a question with its answer and saves the completed tick', async () => {
    const page = await openReview();
    expect(page.text).toContain('Maps › Sets');

    await page.click('Question 1');
    expect(page.text).toContain('Answer 1');

    await page.click('Mark Question 1 as completed');
    const saved = await page.answer('PATCH', '/items/11/progress', { status: 'DONE' });
    expect(saved.request.body).toEqual({ status: 'DONE' });
    expect(page.text).toContain('1 of 1 completed');
  });

  it('saves the questions that were left', async () => {
    const page = await openReview();
    await page.click('Save the 1 questions not saved yet');
    const sent = await page.answer('POST', '/imports/7/approve', { approvedCount: 1, job: job({ status: 'COMPLETED' }) });
    expect(sent.request.body).toEqual({ all: true });

    await page.answer('GET', '/imports/7/candidates', [SAVED, { ...OPEN, status: 'APPROVED', createdItemId: 12 }]);
    await page.answer('GET', '/topics/1/subtopics', []);
    expect(page.find('Save the 1 questions not saved yet')).toBeUndefined();
  });
});
