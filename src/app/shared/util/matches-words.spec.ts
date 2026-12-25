import { matchesWords } from './matches-words';

describe('matchesWords', () => {
  it('needs every word, in any order and any case', () => {
    expect(matchesWords('Java Developer › Streams', 'streams JAVA')).toBe(true);
    expect(matchesWords('Java Developer › Streams', 'streams python')).toBe(false);
    expect(matchesWords('Anything', '  ')).toBe(true);
  });
});
