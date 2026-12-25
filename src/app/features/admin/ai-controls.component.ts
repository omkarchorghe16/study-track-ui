import { Component, inject, signal } from '@angular/core';
import { Observable } from 'rxjs';
import { AiControls } from '../../core/models/admin.models';
import { AdminService } from '../../core/services/admin.service';
import { apiErrorMessage } from '../../core/services/api-error';
import { ToastService } from '../../core/services/toast.service';
import { ErrorBannerComponent } from '../../shared/ui/error-banner.component';

/** Switch AI features off, everywhere or for one topic, and limit the calls per day. A change is saved at once. */
@Component({
  selector: 'app-ai-controls',
  imports: [ErrorBannerComponent],
  template: `
    <h2>AI switches and limit</h2>
    @if (error()) {
      <app-error-banner [message]="error()" [retryable]="true" (retry)="load()" />
    }
    @if (controls(); as current) {
      <fieldset class="card">
        <legend>Features</legend>
        @for (each of current.features; track each.feature) {
          <label
            ><input #on type="checkbox" [checked]="each.enabled" (change)="setFeature(each.feature, on.checked)" /> {{ each.label }}</label
          >
        }
      </fieldset>
      <fieldset class="card">
        <legend>Calls per day</legend>
        <p>{{ current.usedToday }} of {{ current.dailyLimit }} used today.</p>
        <label class="field"
          ><span>Daily limit</span><input #limit type="number" min="0" max="100000" [value]="current.dailyLimit"
        /></label>
        <button type="button" class="btn btn-small btn-primary" (click)="setLimit(limit.value)">Save limit</button>
      </fieldset>
      <fieldset class="card">
        <legend>AI per topic</legend>
        @for (topic of current.topics; track topic.topicId) {
          <label
            ><input #on type="checkbox" [checked]="topic.aiEnabled" (change)="setTopic(topic.topicId, on.checked)" />
            {{ topic.name }}</label
          >
        } @empty {
          <p class="text-muted">You have not added any topics.</p>
        }
      </fieldset>
    } @else if (!error()) {
      <p class="skeleton" role="status">Loading…</p>
    }
  `,
  styles: `
    fieldset {
      display: grid;
      gap: 8px;
      margin: 0 0 12px;
      padding: 14px 16px;
      justify-items: start;
    }
  `,
})
export class AiControlsComponent {
  private readonly adminService = inject(AdminService);
  private readonly toastService = inject(ToastService);

  protected readonly controls = signal<AiControls | null>(null);
  protected readonly error = signal<string | null>(null);

  constructor() {
    this.load();
  }

  protected load(): void {
    this.error.set(null);
    this.adminService.readAiControls().subscribe({
      next: (controls) => this.controls.set(controls),
      error: (error: unknown) => this.error.set(apiErrorMessage(error, 'Could not load the AI settings.')),
    });
  }

  protected setFeature(feature: string, enabled: boolean): void {
    this.apply(this.adminService.setAiFeature(feature, enabled));
  }

  protected setTopic(topicId: number, enabled: boolean): void {
    this.apply(this.adminService.setTopicAi(topicId, enabled));
  }

  protected setLimit(value: string): void {
    const limit = Number(value);
    if (!Number.isInteger(limit) || limit < 0 || limit > 100000) {
      this.toastService.showError('Give a whole number from 0 to 100000.');
      return;
    }
    this.apply(this.adminService.setDailyLimit(limit));
  }

  private apply(change: Observable<void>): void {
    change.subscribe({
      next: () => {
        this.toastService.showSuccess('Saved.');
        this.load();
      },
      error: (error: unknown) => {
        this.toastService.showError(apiErrorMessage(error, 'Could not save the change.'));
        this.load();
      },
    });
  }
}
