import { Component, input, output } from '@angular/core';

/** Select all, approve the ticked ones, or approve everything that waits. */
@Component({
  selector: 'app-approval-toolbar',
  template: `
    @if (total()) {
      <label
        ><input type="checkbox" [checked]="selected() === total()" (change)="selectAll.emit(all.checked)" #all /> Select all
        {{ total() }} waiting</label
      >
      <button type="button" class="btn btn-small btn-primary" [disabled]="busy() || !selected()" (click)="approveSelected.emit()">
        Approve selected ({{ selected() }})
      </button>
      <button type="button" class="btn btn-small" [disabled]="busy()" (click)="approveAll.emit()">{{ allLabel() }}</button>
    } @else {
      <span class="text-muted">Nothing waits for approval.</span>
    }
  `,
  styles: `
    :host {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 10px;
      margin-bottom: 12px;
    }
  `,
})
export class ApprovalToolbarComponent {
  readonly total = input.required<number>();
  readonly selected = input.required<number>();
  readonly busy = input(false);
  /** Names the last button when the list is narrowed, so it says what it covers. */
  readonly allLabel = input('Approve all');
  readonly selectAll = output<boolean>();
  readonly approveSelected = output<void>();
  readonly approveAll = output<void>();
}
