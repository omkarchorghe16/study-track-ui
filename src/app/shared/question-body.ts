/** A question's body, unless it only repeats the title. */
export function bodyBeyondTitle(item: { title: string; questionHtml?: string } | null): string | null {
  const html = item?.questionHtml;
  if (!item || !html) {
    return null;
  }
  const text = new DOMParser().parseFromString(html, 'text/html').body.textContent?.trim();
  return text === item.title.trim() && !/<(img|pre|code|table)\b/i.test(html) ? null : html;
}
