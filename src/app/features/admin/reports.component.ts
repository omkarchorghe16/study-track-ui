import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AnswerReport } from '../../core/models/admin.models';
import { AdminService } from '../../core/services/admin.service';
import { apiErrorMessage } from '../../core/services/api-error';
import { ToastService } from '../../core/services/toast.service';
import { ErrorBannerComponent } from '../../shared/ui/error-banner.component';

/** Answers reported as wrong. */
@Component({
  selector: 'app-reports',
  imports: [DatePipe, ErrorBannerComponent, RouterLink],
  template: `
    <h2>Reported answers</h2>
    @if (error()) {
      <app-error-banner [message]="error()" [retryable]="true" (retry)="load()" />
    }
    @if (reports(); as list) {
      @for (report of list; track report.id) {
        <article class="card report">
          <h3>
            <a [routerLink]="['/items', report.itemId]">{{ report.title }}</a>
          </h3>
          <p>{{ report.note }}</p>
          <p class="text-muted">{{ report.createdAt | date: 'medium' }}</p>
          <button type="button" class="btn btn-small" (click)="resolve(report)">Mark as dealt with</button>
        </article>
      } @empty {
        <p class="text-muted">No open reports.</p>
      }
    } @else if (!error()) {
      <p class="skeleton" role="status">Loading…</p>
    }
  `,
  styles: `
    .report {
      padding: 14px 16px;
      margin-bottom: 10px;
    }
    h3 {
      margin: 0;
      font-size: 0.95rem;
    }
    p {
      white-space: pre-wrap;
    }
  `,
})
export class ReportsComponent {
  private readonly adminService = inject(AdminService);
  private readonly toastService = inject(ToastService);

  protected readonly reports = signal<AnswerReport[] | null>(null);
  protected readonly error = signal<string | null>(null);

  constructor() {
    this.load();
  }

  protected load(): void {
    this.error.set(null);
    this.adminService.listReports().subscribe({
      next: (reports) => this.reports.set(reports),
      error: (error: unknown) => this.error.set(apiErrorMessage(error, 'Could not load the reports.')),
    });
  }

  protected resolve(report: AnswerReport): void {
    this.adminService.resolveReport(report.id).subscribe({
      next: () => this.load(),
      error: (error: unknown) => this.toastService.showError(apiErrorMessage(error, 'Could not close the report.')),
    });
  }
}
