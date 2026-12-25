import { Component, computed, input, output, signal } from '@angular/core';
import { AdminCatalogTrack } from '../../core/models/catalog.models';

/** Pick a catalog topic in two steps: the role, then one of its topics. Nothing is picked for the admin. */
@Component({
  selector: 'app-catalog-topic-picker',
  template: `
    <label class="field"
      ><span>Role</span>
      <select #role (change)="selectRole(role.value)">
        <option value="" [selected]="roleId() === null">Select role</option>
        @for (option of roles(); track option.id) {
          <option [value]="option.id" [selected]="option.id === roleId()">{{ option.name }}</option>
        }
      </select>
    </label>
    <label class="field"
      ><span>Topic</span>
      <select #topic [disabled]="!track()" (change)="topicChange.emit(topic.value ? +topic.value : null)">
        <option value="">Select topic</option>
        @for (option of track()?.topics; track option.id) {
          <option [value]="option.id">{{ option.name }}</option>
        }
      </select>
    </label>
  `,
  styles: `
    :host {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      margin-bottom: 12px;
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
  readonly topicChange = output<number | null>();

  protected readonly roleId = signal<number | null>(null);
  /** Roles without topics have nothing to pick. */
  protected readonly roles = computed(() => this.tracks().filter((each) => each.topics.length));
  protected readonly track = computed(() => this.roles().find((each) => each.id === this.roleId()));

  protected selectRole(value: string): void {
    this.roleId.set(value ? Number(value) : null);
    this.topicChange.emit(null);
  }
}
