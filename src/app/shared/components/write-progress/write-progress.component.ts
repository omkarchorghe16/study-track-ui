import { Component, inject } from '@angular/core';
import { QuestionWriterService } from '../../../core/services/question-writer.service';

/** What the AI is writing right now, with a way to stop. Shows nothing when it is not writing. */
@Component({
  selector: 'app-write-progress',
  template: `
    <div role="status">
      @if (writer.job(); as job) {
        <div class="card progress">
          <span class="spinner" aria-hidden="true"></span>
          <p>
            {{
              job.wanted
                ? job.label + ': writing questions, ' + job.added + ' of ' + job.wanted + ' added…'
                : job.current === null
                  ? job.label + ': looking for missing subtopics…'
                  : job.label + ': writing questions, ' + job.done + ' of ' + job.total + ' subtopics done, ' + job.added + ' added…'
            }}
          </p>
          <button type="button" class="btn btn-small" [disabled]="job.stopping" (click)="writer.stop()">
            {{ job.stopping ? 'Stopping…' : 'Stop' }}
          </button>
        </div>
      }
    </div>
  `,
  styles: `
    .progress {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 10px;
      margin: 12px 0;
      padding: 12px 16px;
    }
    p {
      flex: 1;
      margin: 0;
    }
  `,
})
export class WriteProgressComponent {
  protected readonly writer = inject(QuestionWriterService);
}
