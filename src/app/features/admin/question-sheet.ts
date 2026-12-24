const OPTIONS = ['option1', 'option2', 'option3', 'option4'];

/**
 * The rows of the question template as import entries. Row 1 names the columns. In the sheet `correctOption` counts
 * from 1, the number of the option column; the API counts from 0. Empty and example rows are left out.
 */
export function questionsFromRows(rows: unknown[][]): Record<string, unknown>[] | null {
  const [head = [], ...body] = rows.map((row) => row.map((cell) => String(cell ?? '').trim()));
  const names = head.map((name) => String(name).toLowerCase());
  if (!['track', 'topic', 'subtopic', 'question', 'answer'].every((name) => names.includes(name))) {
    return null;
  }
  return body
    .map((row) => (name: string) => String(row[names.indexOf(name.toLowerCase())] ?? ''))
    .filter((cell) => (cell('question') || cell('track')) && !cell('track').toLowerCase().startsWith('example'))
    .map((cell) => {
      const options = OPTIONS.map(cell).filter(Boolean);
      const correct = Number(cell('correctOption'));
      return {
        track: cell('track'),
        topic: cell('topic'),
        subtopic: cell('subtopic'),
        type: cell('type').toUpperCase().replace(/\s+/g, '_'),
        difficulty: cell('difficulty').toUpperCase(),
        question: cell('question'),
        options,
        correctOption: options.length && correct >= 1 ? correct - 1 : null,
        answer: cell('answer'),
        explanation: cell('explanation'),
        code: cell('code'),
      };
    });
}
