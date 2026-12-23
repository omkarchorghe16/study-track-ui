import { Component, computed, input, linkedSignal, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SubtopicNode } from '../../core/models/subtopic.models';
import { ProgressBarComponent } from '../../shared/components/progress-bar/progress-bar.component';

/** A search box appears once there are more subtopics than this to look through. */
const SEARCH_FROM = 7;

function flatten(nodes: SubtopicNode[]): SubtopicNode[] {
  return nodes.flatMap((node) => [node, ...flatten(node.children)]);
}

/** Cards for a list of subtopics with their progress; "Open" shows that subtopic's questions. */
@Component({
  selector: 'app-subtopic-overview',
  standalone: true,
  imports: [ProgressBarComponent, RouterLink],
  template: `
    @if (everything().length >= searchFrom) {
      <label class="field search"
        ><span>Find a subtopic</span>
        <input type="search" autocomplete="off" [value]="query()" (input)="query.set($any($event.target).value)" />
      </label>
    }
    <ul class="subtopic-cards">
      @for (subtopic of shown(); track subtopic.id) {
        <li class="subtopic-card">
          <h3>{{ subtopic.name }}</h3>
          <p>
            {{ subtopic.totalDoneCount }} of {{ subtopic.totalItemCount }} questions done
            @if (subtopic.children.length) {
              · {{ subtopic.children.length }} subtopics
            }
            @if (subtopic.completed) {
              · <span class="completed">✓ Completed</span>
            }
          </p>
          @if (subtopic.totalItemCount) {
            <p class="levels">
              @if (subtopic.difficultyCounts.easy) {
                <span class="badge easy">Easy {{ subtopic.difficultyCounts.easyDone }}/{{ subtopic.difficultyCounts.easy }}</span>
              }
              @if (subtopic.difficultyCounts.medium) {
                <span class="badge medium">Medium {{ subtopic.difficultyCounts.mediumDone }}/{{ subtopic.difficultyCounts.medium }}</span>
              }
              @if (subtopic.difficultyCounts.hard) {
                <span class="badge hard">Hard {{ subtopic.difficultyCounts.hardDone }}/{{ subtopic.difficultyCounts.hard }}</span>
              }
            </p>
          }
          <app-progress-bar [value]="subtopic.percentDone" [label]="subtopic.name + ' progress'"></app-progress-bar>
          <div class="actions-row">
            <button
              type="button"
              class="btn btn-small btn-primary"
              [attr.aria-label]="'Open ' + subtopic.name"
              (click)="opened.emit(subtopic.id)"
            >
              Open
            </button>
            @if (subtopic.totalItemCount) {
              <a class="btn btn-small" [routerLink]="['/subtopics', subtopic.id, 'study']" [attr.aria-label]="'Study ' + subtopic.name"
                >Study</a
              >
            }
          </div>
        </li>
      } @empty {
        <li class="text-muted">No subtopic matches “{{ query() }}”.</li>
      }
    </ul>
  `,
  styles: [
    `
      .search {
        max-width: 320px;
      }
      .subtopic-cards {
        list-style: none;
        margin: 0 0 18px;
        padding: 0;
        display: grid;
        gap: 12px;
        grid-template-columns: repeat(auto-fill, minmax(210px, 1fr));
      }
      .subtopic-card {
        display: flex;
        flex-direction: column;
        gap: 8px;
        padding: 14px;
        border: 1px solid var(--border);
        border-radius: 10px;
      }
      h3 {
        margin: 0;
        font-size: 0.9rem;
        flex: 1;
      }
      p {
        margin: 0;
        color: var(--muted);
        font-size: 0.75rem;
      }
      .levels {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
      }
    `,
  ],
})
export class SubtopicOverviewComponent {
  readonly subtopics = input.required<SubtopicNode[]>();
  readonly opened = output<number>();

  protected readonly searchFrom = SEARCH_FROM;
  /** Cleared whenever another list of subtopics is shown. */
  protected readonly query = linkedSignal({ source: this.subtopics, computation: () => '' });
  protected readonly everything = computed(() => flatten(this.subtopics()));
  /** The list itself, or while searching every match at any depth. */
  protected readonly shown = computed(() => {
    const query = this.query().trim().toLowerCase();
    return query ? this.everything().filter((each) => each.name.toLowerCase().includes(query)) : this.subtopics();
  });
}
