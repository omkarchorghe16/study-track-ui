import { Component, computed, input, output } from '@angular/core';
import { SubtopicWriting } from '../../core/models/catalog.models';

/** How much of a role or topic has questions saved, with the button that writes the rest. */
@Component({
  selector: 'app-writing-progress',
  template: `
    @if (running()) {
      <span class="text-muted" role="status">Writing, or waiting its turn… {{ saved() }} of {{ subtopics().length }} saved</span>
      @if (stoppable()) {
        <button type="button" class="btn btn-small btn-danger" [attr.aria-label]="'Stop writing ' + name()" (click)="stopped.emit()">
          Stop
        </button>
      }
    } @else if (!subtopics().length) {
      <button type="button" class="btn btn-small" [attr.aria-label]="'Write topics and questions for ' + name()" (click)="started.emit()">
        Write topics and questions
      </button>
    } @else if (pending()) {
      <span class="text-muted">{{ saved() }} of {{ subtopics().length }} saved</span>
      <button
        type="button"
        class="btn btn-small"
        [attr.aria-label]="'Write ' + pending() + ' pending for ' + name()"
        (click)="started.emit()"
      >
        Write {{ pending() }} pending
      </button>
    } @else {
      <span class="text-muted">✓ Questions saved for all {{ subtopics().length }} subtopics</span>
    }
    @if (listed() && subtopics().length) {
      <details>
        <summary [attr.aria-label]="'Subtopics of ' + name()">Subtopics</summary>
        <ul>
          @for (subtopic of subtopics(); track subtopic.id) {
            <li>
              <label>
                <input type="checkbox" disabled [checked]="subtopic.questions > 0" />
                {{ subtopic.name }}
                <span class="text-muted">
                  {{ subtopic.writing ? 'writing…' : subtopic.questions ? subtopic.questions + ' questions' : 'pending' }}
                </span>
              </label>
            </li>
          }
        </ul>
      </details>
    }
  `,
  styles: `
    :host {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
      font-size: 0.8rem;
    }
    details {
      flex-basis: 100%;
    }
    ul {
      margin: 6px 0 0;
      padding: 0;
      list-style: none;
    }
    label {
      display: flex;
      gap: 8px;
      align-items: baseline;
    }
  `,
})
export class WritingProgressComponent {
  readonly name = input.required<string>();
  readonly subtopics = input<SubtopicWriting[]>([]);
  readonly running = input(false);
  /** Stop ends every job of the role, so only the role offers it. */
  readonly stoppable = input(false);
  /** Lists the subtopics with a tick for each one saved. */
  readonly listed = input(false);
  readonly started = output<void>();
  readonly stopped = output<void>();

  protected readonly saved = computed(() => this.subtopics().filter((subtopic) => subtopic.questions > 0).length);
  protected readonly pending = computed(() => this.subtopics().length - this.saved());
}
