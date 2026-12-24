import { Component, computed, input, output } from '@angular/core';
import { AdminCatalogTrack } from '../../core/models/catalog.models';

/** Pick a catalog topic in two steps: the role, then one of its topics. */
@Component({
  selector: 'app-catalog-topic-picker',
  template: `
    <label class="field"
      ><span>Role</span>
      <select #role [disabled]="disabled()" (change)="selectRole(+role.value)">
        @for (option of roles(); track option.id) {
          <option [value]="option.id" [selected]="option.id === track()?.id">{{ option.name }}</option>
        }
      </select>
    </label>
    <label class="field"
      ><span>Topic</span>
      <select #topic [disabled]="disabled()" (change)="topicChange.emit(+topic.value)">
        @for (option of track()?.topics; track option.id) {
          <option [value]="option.id" [selected]="option.id === topicId()">{{ option.name }}</option>
        }
      </select>
    </label>
  `,
  styles: `
    :host {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
    }
    .field {
      flex: 1 1 220px;
    }
    select {
      width: 100%;
    }
  `,
})
export class CatalogTopicPickerComponent {
  readonly tracks = input.required<AdminCatalogTrack[]>();
  readonly topicId = input.required<number | null>();
  readonly disabled = input(false);
  readonly topicChange = output<number>();

  /** Roles without topics have nothing to pick. */
  protected readonly roles = computed(() => this.tracks().filter((each) => each.topics.length));
  protected readonly track = computed(() => this.roles().find((each) => each.topics.some((topic) => topic.id === this.topicId())));

  protected selectRole(trackId: number): void {
    const first = this.roles().find((each) => each.id === trackId)?.topics[0];
    if (first) {
      this.topicChange.emit(first.id);
    }
  }
}
