import { ReportsComponent } from './reports.component';
import { AiControlsComponent } from './ai-controls.component';
import { CatalogContentComponent } from './catalog-content.component';
import { Component, inject, signal } from '@angular/core';
import { UsersService } from '../../core/services/users.service';
import { ShellComponent } from '../../shared/components/shell/shell.component';
import { CatalogExplanationsComponent } from '../catalog/catalog-explanations.component';
import { CatalogImportComponent } from '../catalog/catalog-import.component';
import { QuestionDraftsComponent } from './question-drafts.component';
import { CatalogVisibilityComponent } from './catalog-visibility.component';

type AdminSection = 'visibility' | 'content' | 'drafts' | 'import' | 'explanations' | 'ai' | 'reports';
import { EmptyStateComponent } from '../../shared/ui/empty-state.component';

/** Admin tools, chosen from a menu on the right. The API checks the admin right on every call. */
@Component({
  selector: 'app-admin',
  standalone: true,
  imports: [
    EmptyStateComponent,
    ShellComponent,
    CatalogVisibilityComponent,
    CatalogImportComponent,
    CatalogExplanationsComponent,
    QuestionDraftsComponent,
    CatalogContentComponent,
    AiControlsComponent,
    ReportsComponent,
  ],
  template: `
    <app-shell>
      <section class="page-shell">
        <header class="page-header">
          <div>
            <h1>Admin</h1>
            <p>Manage the shared catalog.</p>
          </div>
        </header>
        @if (isAdmin() === false) {
          <app-empty-state><p>Only an admin can use this page.</p></app-empty-state>
        } @else if (isAdmin()) {
          <div class="admin-layout">
            <div>
              @switch (section()) {
                @case ('visibility') {
                  <app-catalog-visibility></app-catalog-visibility>
                }
                @case ('content') {
                  <app-catalog-content></app-catalog-content>
                }
                @case ('ai') {
                  <app-ai-controls></app-ai-controls>
                }
                @case ('reports') {
                  <app-reports></app-reports>
                }
                @case ('drafts') {
                  <app-question-drafts></app-question-drafts>
                }
                @case ('import') {
                  <app-catalog-import></app-catalog-import>
                }
                @case ('explanations') {
                  <app-catalog-explanations></app-catalog-explanations>
                }
              }
            </div>
            <nav class="card admin-menu" aria-label="Admin menu">
              @for (item of menu; track item.id) {
                <button
                  type="button"
                  class="btn"
                  [class.btn-primary]="section() === item.id"
                  [attr.aria-current]="section() === item.id ? 'page' : null"
                  (click)="section.set(item.id)"
                >
                  {{ item.label }}
                </button>
              }
            </nav>
          </div>
        } @else {
          <p class="skeleton" role="status">Loading…</p>
        }
      </section>
    </app-shell>
  `,
  styles: [
    `
      .admin-layout {
        display: grid;
        grid-template-columns: minmax(0, 1fr) 220px;
        gap: 20px;
        align-items: start;
      }
      .admin-menu {
        display: grid;
        gap: 8px;
        padding: 12px;
        position: sticky;
        top: 70px;
      }
      @media (max-width: 700px) {
        .admin-layout {
          grid-template-columns: 1fr;
        }
        .admin-menu {
          position: static;
          order: -1;
        }
      }
    `,
  ],
})
export class AdminComponent {
  protected readonly menu: readonly { id: AdminSection; label: string }[] = [
    { id: 'visibility', label: 'Catalog visibility' },
    { id: 'content', label: 'Subtopics & questions' },
    { id: 'drafts', label: 'Question drafts' },
    { id: 'import', label: 'Import CSV' },
    { id: 'explanations', label: 'AI explanations' },
    { id: 'ai', label: 'AI switches' },
    { id: 'reports', label: 'Reports' },
  ];
  protected readonly section = signal<AdminSection>('visibility');
  /** Null while the current user is being read. */
  protected readonly isAdmin = signal<boolean | null>(null);

  constructor() {
    inject(UsersService)
      .getCurrentUser()
      .subscribe({
        next: (user) => this.isAdmin.set(user.admin),
        error: () => this.isAdmin.set(false),
      });
  }
}
