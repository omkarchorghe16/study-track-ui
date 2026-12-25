import { NgTemplateOutlet } from '@angular/common';
import { Component, effect, inject, input, output, signal, untracked } from '@angular/core';
import { CatalogSubtopic, CatalogTopic } from '../../core/models/catalog.models';
import { apiErrorMessage } from '../../core/services/api-error';
import { CatalogService } from '../../core/services/catalog.service';
import { ToastService } from '../../core/services/toast.service';
import { ErrorBannerComponent } from '../../shared/ui/error-banner.component';
import { NameDialogComponent } from './name-dialog.component';

/** The subtopics of the one catalog topic picked above; an admin can add more. */
@Component({
  selector: 'app-subtopic-panel',
  imports: [ErrorBannerComponent, NameDialogComponent, NgTemplateOutlet],
  template: `
    <section class="card panel" id="subtopic-panel" [attr.aria-label]="'Subtopics of ' + topic().name">
      <div class="head">
        <h2>Subtopics of {{ topic().name }}</h2>
        <span class="buttons">
          @if (isAdmin()) {
            <button type="button" class="btn btn-small btn-primary" (click)="adding.set(true)">Add subtopic</button>
          }
          <button type="button" class="btn btn-small btn-ghost" (click)="closed.emit()">Close</button>
        </span>
      </div>
      @if (error()) {
        <app-error-banner [message]="error()" />
      }
      @if (subtopics(); as list) {
        @if (list.length) {
          <ng-container *ngTemplateOutlet="tree; context: { $implicit: list }" />
        } @else {
          <p class="text-muted">No subtopics yet.</p>
        }
      } @else if (!error()) {
        <p class="skeleton" role="status">Loading subtopics…</p>
      }
    </section>
    <ng-template #tree let-nodes>
      <ul>
        @for (node of nodes; track node.id) {
          <li>
            <span>{{ node.name }}</span>
            @if (node.children.length) {
              <ng-container *ngTemplateOutlet="tree; context: { $implicit: node.children }" />
            }
          </li>
        }
      </ul>
    </ng-template>
    <app-name-dialog
      [open]="adding()"
      [heading]="'Add a subtopic to ' + topic().name"
      label="Subtopic name"
      [maxLength]="200"
      [save]="create"
      (saved)="onAdded($event)"
      (closed)="adding.set(false)"
    />
  `,
  styles: `
    .panel {
      padding: 16px 18px;
      margin-bottom: 20px;
    }
    .head {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    .buttons {
      display: flex;
      gap: 8px;
    }
    h2 {
      margin: 0;
      font-size: 1rem;
    }
    ul {
      list-style: none;
      margin: 8px 0 0;
      padding: 0;
    }
    li {
      padding: 7px 10px;
      border-top: 1px solid var(--border);
    }
    li ul {
      margin-left: 12px;
    }
  `,
})
export class SubtopicPanelComponent {
  private readonly catalogService = inject(CatalogService);
  private readonly toastService = inject(ToastService);

  readonly topic = input.required<CatalogTopic>();
  readonly isAdmin = input(false);
  readonly added = output<void>();
  readonly closed = output<void>();

  protected readonly subtopics = signal<CatalogSubtopic[] | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly adding = signal(false);
  protected readonly create = (name: string) => this.catalogService.addSubtopic(this.topic().id, name);

  constructor() {
    effect(() => {
      const id = this.topic().id;
      untracked(() => {
        this.subtopics.set(null);
        this.load(id);
      });
    });
  }

  protected onAdded(name: string): void {
    this.adding.set(false);
    this.toastService.showSuccess(`“${name}” added.`);
    this.load(this.topic().id);
    this.added.emit();
  }

  private load(topicId: number): void {
    this.error.set(null);
    this.catalogService.listTopicSubtopics(topicId).subscribe({
      // Another topic may have been picked while this one was loading.
      next: (subtopics) => this.topic().id === topicId && this.subtopics.set(subtopics),
      error: (error: unknown) => this.error.set(apiErrorMessage(error, 'Could not load the subtopics.')),
    });
  }
}
