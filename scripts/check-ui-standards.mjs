// Fails when a page breaks the shared look: a font size outside the type scale, or a button that is not a shared button.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

// Rows and navigation that happen to be buttons. A new action button is never added here.
const notButtons = ['all-items', 'item-title', 'candidate-title', 'subtopic-name', 'jump', 'bell', 'menu-row'];
const problems = [];

for (const name of readdirSync('src', { recursive: true })) {
  const file = join('src', name);
  if (!/\.(ts|html|scss)$/.test(file) || file.endsWith('.spec.ts') || file.endsWith('_tokens.scss')) continue;
  const text = readFileSync(file, 'utf8');
  const report = (index, message) => problems.push(`${file}:${text.slice(0, index).split('\n').length} ${message}`);
  for (const found of text.matchAll(/font-size:\s*([^;`"\n}]+)/g)) {
    if (!/^(var\(--text-|inherit$|0$|[\d.]+em$|[\d.]+%$)/.test(found[1].trim())) {
      report(found.index, `font size "${found[1].trim()}": use var(--text-...)`);
    }
  }
  for (const found of text.matchAll(/<button\b(?:[^>"]|"[^"]*")*>/g)) {
    const classes = /\sclass="([^"]*)"/.exec(found[0])?.[1].split(/\s+/) ?? [];
    if (!classes.some((item) => item === 'btn' || item === 'icon-btn' || notButtons.includes(item))) {
      report(found.index, 'button without the "btn" or "icon-btn" class');
    }
  }
  for (const found of text.matchAll(/btn-ghost/g)) report(found.index, 'borderless buttons are not used');
}

if (problems.length) {
  console.error(problems.join('\n'));
  process.exit(1);
}
console.log('ui standards: ok');
