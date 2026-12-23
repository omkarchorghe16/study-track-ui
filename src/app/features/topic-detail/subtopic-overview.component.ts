import { Component, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SubtopicNode } from '../../core/models/subtopic.models';
import { ProgressBarComponent } from '../../shared/components/progress-bar/progress-bar.component';

/** Cards for a list of subtopics with their progress; "Open" shows that subtopic's questions. */
@Component({
  selector: 'app-subtopic-overview',
  standalone: true,
  imports: [ProgressBarComponent, RouterLink],
  template: `
    <ul class="subtopic-cards">
      @for (subtopic of subtopics(); track subtopic.id) {
        <li class="subtopic-card">
          <h3>{{ subtopic.name }}</h3>
          <p>
            {{ subtopic.totalDoneCount }} of {{ subtopic.totalItemCount }} questions done
            @if (subtopic.children.length) { · {{ subtopic.children.length }} subtopics }
            @if (subtopic.completed) { · <span class="completed">✓ Completed</span> }
          </p>
          <app-progress-bar [value]="subtopic.percentDone" [label]="subtopic.name + ' progress'"></app-progress-bar>
          <div class="actions-row">
            <button type="button" class="btn btn-small btn-primary" [attr.aria-label]="'Open ' + subtopic.name"
                    (click)="opened.emit(subtopic.id)">Open</button>
            @if (subtopic.totalItemCount) {
              <a class="btn btn-small" [routerLink]="['/subtopics', subtopic.id, 'study']" [attr.aria-label]="'Study ' + subtopic.name">Study</a>
            }
          </div>
        </li>
      }
    </ul>
  `,
  styles: [`
    .subtopic-cards{list-style:none;margin:0 0 18px;padding:0;display:grid;gap:12px;grid-template-columns:repeat(auto-fill,minmax(210px,1fr))}
    .subtopic-card{display:flex;flex-direction:column;gap:8px;padding:14px;border:1px solid var(--border);border-radius:10px}
    h3{margin:0;font-size:.9rem;flex:1}p{margin:0;color:var(--muted);font-size:.75rem}
  `],
})
export class SubtopicOverviewComponent {
  readonly subtopics = input.required<SubtopicNode[]>();
  readonly opened = output<number>();
}
