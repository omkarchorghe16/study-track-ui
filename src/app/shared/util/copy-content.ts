/**
 * An answer as it is put on the clipboard: HTML for programs that keep formatting (Word, mail, Google Docs) and plain
 * text for all others. Taken from the page, so it is what the reader sees, with closed "Explain more" parts included and
 * the app's own buttons, forms, classes and colours left out.
 */
export interface CopyContent {
  html: string;
  text: string;
}

const LEFT_OUT = [
  '[data-reading="skip"]',
  '[aria-hidden="true"]',
  '[role="status"]',
  '[role="alert"]',
  // A diagram is copied as its arrows in words.
  '.sr-only:not([data-reading="aloud"])',
  'button,form,input,select,textarea,label,script,style,svg',
].join(',');
const KEPT_TAGS = new Set(
  'A,B,BLOCKQUOTE,BR,CODE,EM,FIGCAPTION,FIGURE,H1,H2,H3,H4,H5,H6,HR,I,IMG,LI,OL,P,PRE,S,STRONG,SUB,SUP,TABLE,TBODY,TD,TH,THEAD,TR,U,UL'.split(
    ',',
  ),
);
const KEPT_ATTRIBUTES = ['href', 'src', 'alt', 'colspan', 'rowspan', 'start'];
/** Page boxes; one with words of its own is copied as a paragraph. */
const BOXES = new Set(['DIV', 'SECTION', 'DETAILS', 'DT', 'DD']);
/** Each starts on a line of its own in the plain text. */
const BLOCKS = new Set('BLOCKQUOTE,DIV,FIGURE,FIGCAPTION,H1,H2,H3,H4,H5,H6,HR,LI,OL,P,PRE,TABLE,TR,UL'.split(','));
/** With an empty line around them. */
const SPACED = new Set('BLOCKQUOTE,FIGURE,H1,H2,H3,H4,H5,H6,OL,P,PRE,TABLE,UL'.split(','));

export function copyContent(root: Element): CopyContent {
  const copy = document.createElement('div');
  appendChildren(root, copy);
  return { html: copy.innerHTML.trim(), text: toText(copy) };
}

function appendChildren(from: Element, to: Element): void {
  for (const node of Array.from(from.childNodes)) {
    if (node instanceof Text) {
      appendText(node, to);
    } else if (node instanceof Element && !node.matches(LEFT_OUT)) {
      appendElement(node, to);
    }
  }
}

function appendElement(from: Element, to: Element): void {
  const ownWords = BOXES.has(from.tagName) && Array.from(from.childNodes).some((node) => node instanceof Text && node.data.trim());
  const name = from.tagName === 'SUMMARY' ? 'H4' : ownWords ? 'P' : from.tagName;
  if (!KEPT_TAGS.has(name)) {
    // A box of the page only: what is in it counts.
    appendChildren(from, to);
    return;
  }
  const element = document.createElement(name);
  for (const attribute of KEPT_ATTRIBUTES.filter((each) => from.hasAttribute(each))) {
    const address = attribute === 'href' || attribute === 'src';
    element.setAttribute(attribute, address ? (from as HTMLAnchorElement & HTMLImageElement)[attribute] : from.getAttribute(attribute)!);
  }
  if (name === 'TABLE') {
    element.setAttribute('border', '1');
  }
  appendChildren(from, element);
  if (element.childNodes.length || ['BR', 'HR', 'IMG', 'TD', 'TH'].includes(name)) {
    to.append(element);
  }
}

function appendText(node: Text, to: Element): void {
  const parent = node.parentElement!;
  if (parent.closest('pre')) {
    to.append(node.data);
  } else if (getComputedStyle(parent).whiteSpace.startsWith('pre')) {
    node.data.split('\n').forEach((line, index) => to.append(...(index ? [document.createElement('br'), line] : [line])));
  } else if (node.data.trim() || (to.lastChild && !node.data.includes('\n'))) {
    to.append(node.data.replace(/\s+/g, ' '));
  }
}

function toText(root: Element): string {
  return textOf(root)
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function textOf(node: Node): string {
  if (!(node instanceof Element)) {
    return node.textContent ?? '';
  }
  if (node.tagName === 'BR') {
    return '\n';
  }
  if (node.tagName === 'PRE') {
    return `\n\n${node.textContent}\n\n`;
  }
  if (node.tagName === 'IMG') {
    return node.getAttribute('alt') || (node as HTMLImageElement).src;
  }
  if (node.tagName === 'TR') {
    return `\n${Array.from(node.children, (cell) => textOf(cell).trim()).join('\t')}`;
  }
  const inner = Array.from(node.childNodes, textOf).join('');
  if (node.tagName === 'LI') {
    return `\n${bullet(node)}${inner.trim().replace(/\n{2,}/g, '\n')}`;
  }
  const around = SPACED.has(node.tagName) ? '\n\n' : BLOCKS.has(node.tagName) ? '\n' : '';
  return around ? `${around}${inner.trim()}${around}` : inner;
}

function bullet(item: Element): string {
  const list = item.parentElement;
  if (list?.tagName !== 'OL') {
    return '- ';
  }
  return `${Number(list.getAttribute('start') ?? 1) + Array.from(list.children).indexOf(item)}. `;
}
