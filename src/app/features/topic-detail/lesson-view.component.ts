import { Component, computed, input } from '@angular/core';
import { LessonContent } from '../../core/models/lesson.models';
import { FlowDiagramComponent } from '../../shared/components/flow-diagram/flow-diagram.component';
import { RichContentComponent } from '../../shared/components/rich-content/rich-content.component';
import { codeToHtml } from '../../shared/util/code-html';
import { layOutDiagram } from './lesson-diagram';

/** Draws a lesson's sections in their order, each by its kind. Everything is text; only code goes through HTML, escaped first. */
@Component({
  selector: 'app-lesson-view',
  imports: [FlowDiagramComponent, RichContentComponent],
  templateUrl: './lesson-view.component.html',
  styleUrl: './lesson-view.component.scss',
})
export class LessonViewComponent {
  readonly content = input.required<LessonContent>();

  protected readonly sections = computed(() =>
    this.content().sections.map((section) => ({
      ...section,
      paragraphs: section.text.split(/\n\s*\n/).filter((paragraph) => paragraph.trim()),
      codeHtml: section.kind === 'CODE' ? codeToHtml(section.code, section.language) : '',
      diagram: section.kind === 'DIAGRAM' ? layOutDiagram(section.arrows) : null,
    })),
  );
}
