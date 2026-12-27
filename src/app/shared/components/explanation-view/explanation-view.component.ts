import { Component, computed, input } from '@angular/core';
import { ExplanationContent } from '../../../core/models/explanation.models';
import { codeToHtml } from '../../util/code-html';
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

  protected readonly codeHtml = computed(() => codeToHtml(this.content().example.code, this.content().example.language));
}
