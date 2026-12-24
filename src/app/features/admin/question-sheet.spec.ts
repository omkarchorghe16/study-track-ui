import { questionsFromRows } from './question-sheet';

describe('questionsFromRows', () => {
  it('turns template rows into import entries, counting the right option from 0', () => {
    const rows = [
      ['track', 'topic', 'subtopic', 'type', 'difficulty', 'question', 'option1', 'option2', 'correctOption', 'answer'],
      ['Developer', 'Java', 'Maps', 'multiple choice', 'easy', 'Sorted map?', 'HashMap', 'TreeMap', 2, 'TreeMap'],
      ['Example - delete this row', 'Java', 'Maps', 'THEORY', 'EASY', 'Skipped?', null, null, null, 'Yes'],
      [null, null, null, null, null, null, null, null, null, null],
    ];

    expect(questionsFromRows(rows)).toEqual([
      expect.objectContaining({ type: 'MULTIPLE_CHOICE', difficulty: 'EASY', options: ['HashMap', 'TreeMap'], correctOption: 1 }),
    ]);
  });

  it('refuses a sheet without the template columns', () => {
    expect(questionsFromRows([['name', 'value']])).toBeNull();
  });
});
