import { copyContent } from './copy-content';

function copy(html: string) {
  const root = document.createElement('div');
  root.innerHTML = html;
  document.body.append(root);
  const copied = copyContent(root);
  root.remove();
  return copied;
}

describe('copyContent', () => {
  it('keeps headings, lists and tables in both forms, without the classes of the page', () => {
    const { html, text } = copy(
      `<section class="x"><h3>Terms</h3><ol><li>One</li><li><div><b>Two</b><p>more</p></div></li></ol>
       <table><thead><tr><th>Term</th><th>Meaning</th></tr></thead><tbody><tr><td>ETag</td><td>A version</td></tr></tbody></table></section>`,
    );

    expect(html).toContain('<h3>Terms</h3>');
    expect(html).toContain('<table border="1">');
    expect(html).not.toMatch(/class|section/);
    expect(text).toBe('Terms\n\n1. One\n2. Two\nmore\n\nTerm\tMeaning\nETag\tA version');
  });

  it('keeps the lines of code and drops its colours', () => {
    const { html, text } = copy('<pre><code class="hljs"><span class="hljs-type">int</span> x = 1;\n  x++;</code></pre>');

    expect(html).toBe('<pre><code>int x = 1;\n  x++;</code></pre>');
    expect(text).toBe('int x = 1;\n  x++;');
  });

  it('takes a closed part along and leaves out buttons, drawings and what is not for reading', () => {
    const { text } = copy(
      `<p>Answer with <code>code</code> in it.</p><button>Mark</button><p data-reading="skip">Did you get it right?</p>
       <svg><text>drawn</text></svg><ul class="sr-only" data-reading="aloud"><li>App to API: calls</li></ul>
       <details><summary>Explain more</summary><p>The reason.</p></details>`,
    );

    expect(text).toBe('Answer with code in it.\n\n- App to API: calls\n\nExplain more\n\nThe reason.');
  });

  it('keeps line breaks the page shows, and words that stand in a box of their own', () => {
    const { html, text } = copy('<p style="white-space: pre-line">First\nsecond</p><div>Third</div>');

    expect(html).toBe('<p>First<br>second</p><p>Third</p>');
    expect(text).toBe('First\nsecond\n\nThird');
  });
});
