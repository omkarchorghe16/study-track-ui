import { Component, input, output } from '@angular/core';
import { DIFFICULTIES, QUESTION_KINDS, QuestionFilter } from '../../../core/models/item.models';

/** Difficulty and kind of question, for lists of saved or found questions. */
@Component({
  selector: 'app-question-filter',
  template: `
    <div class="filter-row">
      <label class="field"
        ><span>Difficulty</span>
        <select #difficulty (change)="change('difficulty', difficulty.value)">
          <option value="" [selected]="!filter().difficulty">Any</option>
          @for (level of difficulties; track level.value) {
            <option [value]="level.value" [selected]="filter().difficulty === level.value">{{ level.label }}</option>
          }
        </select>
      </label>
      <label class="field"
        ><span>Kind of question</span>
        <select #kind (change)="change('kind', kind.value)">
          <option value="" [selected]="!filter().kind">Any</option>
          @for (option of kinds; track option.value) {
            <option [value]="option.value" [selected]="filter().kind === option.value">{{ option.label }}</option>
          }
        </select>
      </label>
    </div>
  `,
  styles: `
    .filter-row {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      margin-bottom: 12px;
    }
  `,
})
export class QuestionFilterComponent {
  readonly filter = input<QuestionFilter>({});
  readonly filterChange = output<QuestionFilter>();

  protected readonly difficulties = DIFFICULTIES;
  protected readonly kinds = QUESTION_KINDS;

  protected change(name: keyof QuestionFilter, value: string): void {
    this.filterChange.emit({ ...this.filter(), [name]: value || undefined });
  }
}
