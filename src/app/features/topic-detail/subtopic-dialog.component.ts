import { Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Observable, of, switchMap } from 'rxjs';
import { Subtopic, SubtopicNode, findSubtopicNode, flattenSubtopics, subtreeIds } from '../../core/models/subtopic.models';
import { apiErrorMessage } from '../../core/services/api-error';
import { SubtopicsService } from '../../core/services/subtopics.service';
import { DialogComponent } from '../../shared/components/dialog/dialog.component';

/**
 * Creates a subtopic (under `parentId`, or top level), or renames and moves `subtopic` when one is given.
 * Moving puts the subtopic after its new siblings.
 */
@Component({
  selector: 'app-subtopic-dialog',
  standalone: true,
  imports: [DialogComponent, FormsModule],
  template: `
    <app-dialog [open]="open()" [heading]="subtopic() ? 'Edit subtopic' : 'New subtopic'" (closed)="closed.emit()">
      <form (ngSubmit)="save()">
        @if (error()) {
          <p class="form-error" role="alert">{{ error() }}</p>
        }
        <label class="field"
          ><span>Name</span>
          <input name="name" [(ngModel)]="name" required maxlength="200" placeholder="Spring Security" autocomplete="off" />
        </label>
        <label class="field"
          ><span>Parent subtopic</span>
          <select name="parent" [(ngModel)]="parentId">
            <option [ngValue]="null">None (top level)</option>
            @for (option of parentOptions(); track option.id) {
              <option [ngValue]="option.id">{{ '\\u00a0\\u00a0'.repeat(option.depth) + option.name }}</option>
            }
          </select>
        </label>
        <div class="actions-row end">
          <button type="button" class="btn btn-ghost" (click)="closed.emit()">Cancel</button>
          <button type="submit" class="btn btn-primary" [disabled]="saving() || !name.trim()">{{ saving() ? 'Saving…' : 'Save' }}</button>
        </div>
      </form>
    </app-dialog>
  `,
  styles: [
    `
      .end {
        justify-content: flex-end;
      }
    `,
  ],
})
export class SubtopicDialogComponent {
  private readonly subtopicsService = inject(SubtopicsService);

  readonly open = input(false);
  readonly topicId = input.required<number>();
  readonly tree = input.required<SubtopicNode[]>();
  /** The subtopic being edited, or null to create one. */
  readonly subtopic = input<SubtopicNode | null>(null);
  /** Pre-selected parent when creating. */
  readonly initialParentId = input<number | null>(null);
  readonly saved = output<Subtopic>();
  readonly closed = output<void>();

  protected name = '';
  protected parentId: number | null = null;
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  /** Every subtopic except the edited one and its subtopics, which cannot become its parent. */
  protected readonly parentOptions = computed(() => {
    const subtopic = this.subtopic();
    const excluded = new Set(subtopic ? subtreeIds(subtopic) : []);
    return flattenSubtopics(this.tree()).filter((option) => !excluded.has(option.id));
  });

  constructor() {
    effect(() => {
      if (this.open()) {
        const subtopic = this.subtopic();
        this.name = subtopic?.name ?? '';
        this.parentId = subtopic ? (subtopic.parentId ?? null) : this.initialParentId();
        this.error.set(null);
      }
    });
  }

  protected save(): void {
    const name = this.name.trim();
    if (!name || this.saving()) {
      return;
    }
    this.saving.set(true);
    const subtopic = this.subtopic();
    const request$: Observable<Subtopic> = subtopic
      ? this.updateSubtopic(subtopic, name)
      : this.subtopicsService.createSubtopic({
          topicId: this.topicId(),
          parentId: this.parentId,
          name,
        });
    request$.subscribe({
      next: (saved) => {
        this.saving.set(false);
        this.saved.emit(saved);
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.error.set(apiErrorMessage(error, 'Could not save the subtopic.'));
      },
    });
  }

  private updateSubtopic(subtopic: SubtopicNode, name: string): Observable<Subtopic> {
    const newParentId = this.parentId;
    const parentChanged = newParentId !== (subtopic.parentId ?? null);
    return this.subtopicsService
      .replaceSubtopic(subtopic.id, { name, descriptionHtml: subtopic.descriptionHtml ?? null })
      .pipe(
        switchMap((replaced) =>
          parentChanged
            ? this.subtopicsService.moveSubtopic(subtopic.id, { parentId: newParentId, sortOrder: this.nextSortOrder(newParentId) })
            : of(replaced),
        ),
      );
  }

  private nextSortOrder(parentId: number | null): number {
    const siblings = parentId === null ? this.tree() : (findSubtopicNode(this.tree(), parentId)?.children ?? []);
    return siblings.reduce((max, sibling) => Math.max(max, sibling.sortOrder + 1), 0);
  }
}
