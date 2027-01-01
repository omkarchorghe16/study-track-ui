import { Component, computed, input } from '@angular/core';
import { LessonContent, LessonSection } from '../../core/models/lesson.models';
import { FlowDiagramComponent } from '../../shared/components/flow-diagram/flow-diagram.component';
import { RichContentComponent } from '../../shared/components/rich-content/rich-content.component';
import { codeToHtml } from '../../shared/util/code-html';
import { layOutDiagram } from './lesson-diagram';

/** A picture up to this width leaves room for words beside it, the wider one only on a wide page. */
const NARROW_PICTURE = 480;
const MEDIUM_PICTURE = 640;

/**
 * Draws a lesson's sections, each by its kind: its first picture at the top with the next words beside it, the rest in
 * their order. Everything is text; only code goes through HTML, escaped first.
 */
@Component({
  selector: 'app-lesson-view',
  imports: [FlowDiagramComponent, RichContentComponent],
  templateUrl: './lesson-view.component.html',
  styleUrl: './lesson-view.component.scss',
})
export class LessonViewComponent {
  readonly content = input.required<LessonContent>();

  protected readonly sections = computed(() =>
    pictureFirst(this.content().sections).map((section) => {
      const diagram = section.kind === 'DIAGRAM' ? layOutDiagram(section.arrows) : null;
      return {
        ...section,
        paragraphs: section.text.split(/\n\s*\n/).filter((paragraph) => paragraph.trim()),
        codeHtml: section.kind === 'CODE' ? codeToHtml(section.code, section.language) : '',
        diagram,
        look: diagram ? pictureLook(diagram.width) : section.kind.toLowerCase(),
      };
    }),
  );
}

function pictureFirst(sections: LessonSection[]): LessonSection[] {
  const picture = sections.find((section) => section.kind === 'DIAGRAM');
  return picture ? [picture, ...sections.filter((section) => section !== picture)] : sections;
}

function pictureLook(width: number): string {
  return width <= NARROW_PICTURE ? 'picture narrow' : width <= MEDIUM_PICTURE ? 'picture medium' : 'picture';
}
