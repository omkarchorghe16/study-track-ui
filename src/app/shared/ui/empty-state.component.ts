import { Component } from '@angular/core';

/** The card shown when there is nothing to list; the page supplies the text and the next step. */
@Component({
  selector: 'app-empty-state',
  host: { class: 'card empty-state' },
  template: '<ng-content />',
  styles: ':host { display: block; }',
})
export class EmptyStateComponent {}
