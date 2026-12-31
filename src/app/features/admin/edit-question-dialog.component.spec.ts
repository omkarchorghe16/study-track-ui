import { ToastService } from '../../core/services/toast.service';
import { TestBed } from '@angular/core/testing';
import { openPage } from '../../../testing/page';
import { EditQuestionDialogComponent } from './edit-question-dialog.component';

const QUESTION = '/admin/catalog/questions/973';
const question = {
  id: 973,
  question: 'Which is a map?',
  answer: 'HashMap.',
  explanation: 'It has keys.',
  codeExample: 'new HashMap<>();',
  difficulty: 'EASY',
  type: 'MULTIPLE_CHOICE',
  draft: false,
  visible: true,
  options: ['ArrayList', 'HashMap', 'HashSet'],
  correctOption: 0,
};

describe('EditQuestionDialogComponent', () => {
  it('corrects the options and which one is right, and keeps the rest', async () => {
    const page = await openPage(EditQuestionDialogComponent, { questionId: 973 });
    await page.answer('GET', QUESTION, question);
    let saved = 0;
    page.fixture.componentInstance.saved.subscribe(() => saved++);

    await page.type(page.control<HTMLInputElement>('Option C'), 'TreeSet');
    await page.click('Option B is right');
    // The right one moves up with its option.
    await page.click('Remove option A');
    await page.click('Save');

    const sent = await page.answer('PUT', QUESTION, null);
    expect(sent.request.body).toEqual({
      difficulty: 'EASY',
      question: 'Which is a map?',
      answer: 'HashMap.',
      explanation: 'It has keys.',
      codeExample: 'new HashMap<>();',
      options: ['HashMap', 'TreeSet'],
      correctOption: 0,
    });
    expect(saved).toBe(1);
    expect(TestBed.inject(ToastService).toasts()[0].message).toBe('Question saved.');
  });

  it('cannot be saved without a right option, with an empty one or with two the same', async () => {
    const page = await openPage(EditQuestionDialogComponent, { questionId: 973 });
    await page.answer('GET', QUESTION, question);

    await page.click('Remove option A');
    expect(page.text).toContain('Mark the right option.');
    expect(page.control('Save').disabled).toBe(true);
    expect(page.control('Remove option A').disabled).toBe(true);
    await page.click('Option A is right');
    await page.click('Add option');
    expect(page.text).toContain('Fill in every option or remove it.');
    await page.type(page.control<HTMLInputElement>('Option C'), ' HashMap ');
    expect(page.text).toContain('Two options are the same.');
    await page.type(page.control<HTMLInputElement>('Option C'), 'Array');
    expect(page.control('Save').disabled).toBe(false);
  });

  it('sends no options for another type, and shows why saving failed', async () => {
    const page = await openPage(EditQuestionDialogComponent, { questionId: 973 });
    await page.answer('GET', QUESTION, { ...question, type: 'THEORY', options: [], correctOption: undefined });
    expect(page.find('Add option')).toBeUndefined();

    await page.click('Save');
    const [request] = page.requests('PUT', QUESTION);
    expect(Object.keys(request.request.body as object)).not.toContain('options');
    request.flush({ detail: 'Not allowed here' }, { status: 400, statusText: 'Bad Request' });
    await page.settle();
    expect(page.element.querySelector('[role="alert"]')).not.toBeNull();
  });
});
