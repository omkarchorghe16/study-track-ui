import { WIDGETS, moveTo, readOrder, saveOrder } from './widget-order';

describe('dashboard widget order', () => {
  afterEach(() => localStorage.clear());

  it('moves a widget, keeps the order and adds widgets it has not seen', () => {
    saveOrder(moveTo(WIDGETS, 'topics', 0));
    expect(readOrder()[0]).toBe('topics');

    localStorage.setItem('study-track.dashboard-order', '["chart","gone"]');
    expect(readOrder().slice(0, 2)).toEqual(['chart', 'today']);
    expect(readOrder()).toHaveLength(WIDGETS.length);
  });
});
