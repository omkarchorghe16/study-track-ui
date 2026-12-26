import { ExplanationContent } from '../../../core/models/explanation.models';
import { openPage } from '../../../../testing/page';
import { ExplanationViewComponent } from './explanation-view.component';

const full: ExplanationContent = {
  summary: 'A map finds by key.',
  analogy: 'Like a coat check.',
  keyPoints: ['Fast lookups'],
  howItWorks: [
    { title: 'Hash', detail: 'The key gives a number.' },
    { title: '', detail: 'The number gives a place.' },
  ],
  example: { title: 'Generics', language: 'java', code: 'Map<String, Integer> m & n;', explanation: 'Typed keys.' },
  realWorldExample: { title: 'Cart', scenario: 'Items by id.', howItApplies: 'One lookup each.' },
  commonMistakes: ['A key that changes'],
  interviewTip: 'Mention collisions.',
  comparison: { title: '', headers: ['', 'HashMap'], rows: [['Order', 'None']] },
};
const empty: ExplanationContent = {
  ...full,
  analogy: '',
  keyPoints: [],
  howItWorks: [],
  example: { title: '', language: '', code: '', explanation: '' },
  realWorldExample: { title: '', scenario: '', howItApplies: '' },
  commonMistakes: [],
  interviewTip: '',
  comparison: null,
};
const sections = (element: HTMLElement) => Array.from(element.querySelectorAll('section'), (each) => each.getAttribute('aria-label'));

describe('ExplanationViewComponent', () => {
  it('draws every part it is given', async () => {
    const { element, text } = await openPage(ExplanationViewComponent, { content: full });

    expect(sections(element)).toEqual([
      'In short',
      'Comparison',
      'Analogy',
      'Key points',
      'How it works',
      'Example',
      'Real-world example',
      'Common mistakes',
      'Interview tip',
    ]);
    expect(text).toContain('Side by side');
    expect(text).toContain('Example: Generics');
    expect(text).toContain('In the real world: Cart');
  });

  it('shows the code as text, never as HTML', async () => {
    const { element } = await openPage(ExplanationViewComponent, {
      content: { ...full, example: { ...full.example, language: 'x" onload="', code: '<img src=x onerror=alert(1)>' } },
    });

    expect(element.querySelector('pre')!.textContent).toContain('<img src=x onerror=alert(1)>');
    expect(element.querySelector('img')).toBeNull();
    expect(element.querySelector('[onload]')).toBeNull();
  });

  it('leaves out what does not apply', async () => {
    const { element } = await openPage(ExplanationViewComponent, { content: empty });

    expect(sections(element)).toEqual(['In short']);
  });
});
