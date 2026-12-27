import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ShellComponent } from '../../shared/components/shell/shell.component';
import { AI_ARROWS, AI_BOXES, ENVIRONMENTS, FLOW_ARROWS, FLOW_BOXES, RULES, SYSTEM_ARROWS, SYSTEM_BOXES } from './architecture.content';
import { FlowDiagramComponent } from '../../shared/components/flow-diagram/flow-diagram.component';

/** Admin only: how StudyTrack is built, how content reaches a learner, and the business rules in force. */
@Component({
  selector: 'app-architecture',
  imports: [FlowDiagramComponent, RouterLink, ShellComponent],
  templateUrl: './architecture.component.html',
  styleUrl: './architecture.component.scss',
})
export class ArchitectureComponent {
  protected readonly flowBoxes = FLOW_BOXES;
  protected readonly flowArrows = FLOW_ARROWS;
  protected readonly systemBoxes = SYSTEM_BOXES;
  protected readonly systemArrows = SYSTEM_ARROWS;
  protected readonly aiBoxes = AI_BOXES;
  protected readonly aiArrows = AI_ARROWS;
  protected readonly rules = RULES;
  protected readonly environments = ENVIRONMENTS;
}
