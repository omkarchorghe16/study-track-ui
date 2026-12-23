import { Component, input, output } from '@angular/core';
import { TopicNode } from '../../core/models/topic.models';
import { ProgressBarComponent } from '../../shared/components/progress-bar/progress-bar.component';

/** Cards for a list of topics with their progress; "Open" shows that topic's questions. */
@Component({
  selector: 'app-topic-overview',
  standalone: true,
  imports: [ProgressBarComponent],
  template: `
    <ul class="topic-cards">
      @for (topic of topics(); track topic.id) {
        <li class="topic-card">
          <h3>{{ topic.name }}</h3>
          <p>
            {{ topic.totalDoneCount }} of {{ topic.totalItemCount }} questions done
            @if (topic.children.length) { · {{ topic.children.length }} subtopics }
            @if (topic.completed) { · <span class="completed">✓ Completed</span> }
          </p>
          <app-progress-bar [value]="topic.percentDone" [label]="topic.name + ' progress'"></app-progress-bar>
          <button type="button" class="btn btn-small btn-primary" [attr.aria-label]="'Open ' + topic.name"
                  (click)="opened.emit(topic.id)">Open</button>
        </li>
      }
    </ul>
  `,
  styles: [`
    .topic-cards{list-style:none;margin:0 0 18px;padding:0;display:grid;gap:12px;grid-template-columns:repeat(auto-fill,minmax(210px,1fr))}
    .topic-card{display:flex;flex-direction:column;gap:8px;padding:14px;border:1px solid var(--border);border-radius:10px}
    h3{margin:0;font-size:.9rem;flex:1}p{margin:0;color:var(--muted);font-size:.75rem}.btn{align-self:flex-start}
  `],
})
export class TopicOverviewComponent {
  readonly topics = input.required<TopicNode[]>();
  readonly opened = output<number>();
}
