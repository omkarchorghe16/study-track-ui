/** The closest element around this one that scrolls up and down by itself; null when only the page does. */
export function scrollAreaOf(element: Element): Element | null {
  for (let area = element.parentElement; area && area !== document.body; area = area.parentElement) {
    if (area.scrollHeight > area.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(area).overflowY)) {
      return area;
    }
  }
  return null;
}

/** How far to scroll so that the box is in the middle of what is seen from top to bottom; 0 when it is in view. */
export function scrollNeeded(box: { top: number; bottom: number }, top: number, bottom: number, edge: number): number {
  return box.top < top + edge || box.bottom > bottom - edge ? (box.top + box.bottom - top - bottom) / 2 : 0;
}
