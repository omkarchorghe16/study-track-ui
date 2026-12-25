import { NgTemplateOutlet } from '@angular/common';
import { Component, input, output, signal } from '@angular/core';
import { SubtopicNode } from '../../../core/models/subtopic.models';

/** A topic's subtopic tree as nested lists, for reading. The parent page is told which one is selected. */
@Component({
  selector: 'app-subtopic-tree',
  standalone: true,
  imports: [NgTemplateOutlet],
  template: `
    <ng-template #branch let-nodes>
      <ul class="tree-list">
        @for (node of nodes; track node.id) {
          <li>
            <div
              class="tree-row"
              [class.selected]="node.id === selectedId()"
              [class.current]="node.id === currentId()"
              [class.started]="node.totalDoneCount > 0"
              [class.finished]="node.totalItemCount > 0 && node.totalDoneCount === node.totalItemCount"
              [style.--done]="node.percentDone + '%'"
            >
              @if (node.children.length) {
                <button
                  type="button"
                  class="icon-btn toggle"
                  [attr.aria-expanded]="!isCollapsed(node.id)"
                  [attr.aria-label]="(isCollapsed(node.id) ? 'Expand ' : 'Collapse ') + node.name"
                  (click)="toggle(node.id)"
                >
                  {{ isCollapsed(node.id) ? '▸' : '▾' }}
                </button>
              } @else {
                <span class="toggle-spacer" aria-hidden="true"></span>
              }
              <button
                type="button"
                class="subtopic-name"
                [attr.title]="node.name"
                [attr.aria-current]="node.id === (currentId() ?? selectedId()) ? 'true' : null"
                (click)="selected.emit(node.id)"
              >
                <span class="name-text">
                  @if (node.completed) {
                    <span class="check" title="Marked complete" aria-label="Marked complete">✓</span>
                  } @else if (node.allItemsDone) {
                    <span class="check hint" title="All items done" aria-label="All items done">✓</span>
                  }
                  {{ node.name }}
                </span>
                <span class="count" [attr.aria-label]="node.totalDoneCount + ' of ' + node.totalItemCount + ' items done'">
                  @if (node.totalItemCount) {
                    {{ node.percentDone }}% ·
                  }
                  {{ node.totalItemCount }}
                </span>
              </button>
            </div>
            @if (node.children.length && !isCollapsed(node.id)) {
              <ng-container *ngTemplateOutlet="branch; context: { $implicit: node.children }"></ng-container>
            }
          </li>
        }
      </ul>
    </ng-template>
    <ng-container *ngTemplateOutlet="branch; context: { $implicit: nodes() }"></ng-container>
  `,
  styles: [
    `
      .tree-list {
        list-style: none;
        margin: 0;
        padding: 0;
      }
      .tree-list .tree-list {
        padding-left: 16px;
      }
      .tree-row {
        display: flex;
        align-items: center;
        gap: 2px;
        border-radius: 7px;
      }
      .tree-row:hover {
        background: var(--overlay-1);
      }
      /* How far each one is: a bar along its foot, filled by the share completed. Green once all of it is. */
      .tree-row.started {
        background: linear-gradient(var(--primary), var(--primary)) left bottom / var(--done) 3px no-repeat;
      }
      .tree-row.finished {
        background: color-mix(in srgb, var(--positive) 14%, transparent);
      }
      /* The subtopic of the question on screen. */
      .tree-row.current {
        background-color: color-mix(in srgb, var(--accent) 22%, transparent);
        box-shadow: inset 3px 0 0 var(--accent);
      }
      .tree-row.current .subtopic-name {
        font-weight: 700;
      }
      .tree-row.current .count,
      .tree-row.finished .count {
        color: var(--text);
      }
      /* The one picked in this menu. */
      .tree-row.selected {
        background: color-mix(in srgb, var(--primary) 28%, transparent);
        box-shadow: inset 3px 0 0 var(--primary);
      }
      .tree-row.selected .subtopic-name {
        font-weight: 700;
      }
      .toggle-spacer {
        width: 28px;
        flex: none;
      }
      .toggle {
        flex: none;
      }
      .subtopic-name {
        flex: 1;
        min-width: 0;
        display: flex;
        justify-content: space-between;
        gap: 8px;
        padding: 7px 6px;
        border: 0;
        background: none;
        color: var(--text);
        font-size: var(--text-sm);
        text-align: left;
      }
      .name-text {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .check {
        color: var(--positive);
        font-weight: 700;
        margin-right: 2px;
      }
      .check.hint {
        opacity: 0.55;
      }
      .count {
        flex: none;
        color: var(--muted);
        font-size: var(--text-xs);
      }
    `,
  ],
})
export class SubtopicTreeComponent {
  readonly nodes = input.required<SubtopicNode[]>();
  readonly selectedId = input<number | null>(null);
  /** The subtopic the user is reading in right now, when that differs from the one picked. */
  readonly currentId = input<number | null>(null);
  readonly selected = output<number>();

  private readonly collapsedIds = signal<ReadonlySet<number>>(new Set());

  protected isCollapsed(subtopicId: number): boolean {
    return this.collapsedIds().has(subtopicId);
  }

  protected toggle(subtopicId: number): void {
    this.collapsedIds.update((ids) => {
      const next = new Set(ids);
      if (!next.delete(subtopicId)) {
        next.add(subtopicId);
      }
      return next;
    });
  }
}
