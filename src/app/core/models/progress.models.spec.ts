import { reviewIntervalDays } from './progress.models';

// Mirrors the API's ReviewScheduler.
describe('reviewIntervalDays', () => {
  it('uses the fixed intervals for again and hard', () => {
    expect(reviewIntervalDays('AGAIN', 5)).toBe(1);
    expect(reviewIntervalDays('HARD', 5)).toBe(2);
  });

  it('grows with earlier reviews and stops at a year', () => {
    expect(reviewIntervalDays('GOOD', 0)).toBe(3);
    expect(reviewIntervalDays('EASY', 2)).toBe(12);
    expect(reviewIntervalDays('EASY', 100)).toBe(365);
  });
});
