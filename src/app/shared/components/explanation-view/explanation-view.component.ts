import { Component, computed, input } from '@angular/core';
import { ExplanationContent } from '../../../core/models/explanation.models';
import { RichContentComponent } from '../rich-content/rich-content.component';

/** Draws an AI explanation as cards: summary, analogy, key points, numbered steps, code, real-world example, tips. */
@Component({
  selector: 'app-explanation-view',
  standalone: true,
  imports: [RichContentComponent],
  templateUrl: './explanation-view.component.html',
  styleUrl: './explanation-view.component.scss',
})
export class ExplanationViewComponent {
  readonly content = input.required<ExplanationContent>();

  /** The example as the HTML RichContentComponent highlights; the text is escaped here. */
  protected readonly codeHtml = computed(() => {
    const example = this.content().example;
    const escaped = example.code.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const language = /^[a-z0-9+#-]{1,20}$/.test(example.language) ? ` data-language="${example.language}"` : '';
    return `<pre${language}><code>${escaped}</code></pre>`;
  });
}
