/** Code as the HTML `RichContentComponent` highlights; the text is escaped here. */
export function codeToHtml(code: string, language: string): string {
  const escaped = code.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const known = /^[a-z0-9+#-]{1,20}$/.test(language) ? ` data-language="${language}"` : '';
  return `<pre${known}><code>${escaped}</code></pre>`;
}
