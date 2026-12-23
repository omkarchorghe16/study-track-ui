import { parseAnswer } from './question-import.component';

describe('parseAnswer', () => {
  it('reads an array with or without the fence, keeping code fences inside a question', () => {
    const array = [{ question: 'What prints?\n```\nx\n```' }];
    expect(parseAnswer(JSON.stringify(array))).toEqual(array);
    expect(parseAnswer('```json\n' + JSON.stringify(array) + '\n```\n')).toEqual(array);
  });

  it('refuses anything that is not an array', () => {
    expect(parseAnswer('{"question":"x"}')).toBeNull();
    expect(parseAnswer('Here are your questions: [')).toBeNull();
  });
});
