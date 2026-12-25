/** The dashboard's widgets, in the order they start in. */
export const WIDGETS = ['today', 'goal', 'overall', 'continue', 'flashcards', 'calendar', 'chart', 'topics'] as const;
export type WidgetId = (typeof WIDGETS)[number];

export const WIDGET_NAMES: Record<WidgetId, string> = {
  today: 'Today',
  goal: 'Study goal',
  overall: 'Overall progress',
  continue: 'Continue where you left off',
  flashcards: 'Flashcards',
  calendar: 'Last 12 weeks',
  chart: 'Flashcard reviews',
  topics: 'Topics',
};

const KEY = 'study-track.dashboard-order';

/** The user's order; widgets added since it was saved go to the end. */
export function readOrder(): WidgetId[] {
  let kept: unknown;
  try {
    kept = JSON.parse(localStorage.getItem(KEY) ?? '[]');
  } catch {
    kept = [];
  }
  const known = (Array.isArray(kept) ? kept : []).filter((id): id is WidgetId => (WIDGETS as readonly unknown[]).includes(id));
  return [...new Set([...known, ...WIDGETS])];
}

export function saveOrder(order: readonly WidgetId[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(order));
  } catch {
    // Not remembered, which is all that is lost.
  }
}

/** The list with `id` moved to where the entry at `to` is. */
export function moveTo(order: readonly WidgetId[], id: WidgetId, to: number): WidgetId[] {
  const rest = order.filter((each) => each !== id);
  rest.splice(Math.max(0, Math.min(to, rest.length)), 0, id);
  return rest;
}
