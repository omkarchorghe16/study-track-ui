import { ReportsComponent } from './reports.component';
import { AiControlsComponent } from './ai-controls.component';
import { CatalogQuestionsComponent } from './catalog-questions.component';
import { CatalogRolesComponent } from './catalog-roles.component';
import { CatalogSubtopicsComponent } from './catalog-subtopics.component';
import { CatalogTopicsComponent } from './catalog-topics.component';
import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { UsersService } from '../../core/services/users.service';
import { ShellComponent } from '../../shared/components/shell/shell.component';
import { CatalogExplanationsComponent } from '../catalog/catalog-explanations.component';
import { CatalogImportComponent } from '../catalog/catalog-import.component';
import { QuestionDraftsComponent } from './question-drafts.component';
import { DocumentPreviewComponent } from './document-preview.component';

type AdminSection = 'roles' | 'topics' | 'subtopics' | 'questions' | 'drafts' | 'import' | 'explanations' | 'ai' | 'reports';
import { EmptyStateComponent } from '../../shared/ui/empty-state.component';

/** Admin tools, chosen from a menu at the top. The API checks the admin right on every call. */
@Component({
  selector: 'app-admin',
  standalone: true,
  imports: [
    EmptyStateComponent,
    ShellComponent,
    CatalogRolesComponent,
    CatalogTopicsComponent,
    CatalogSubtopicsComponent,
    CatalogQuestionsComponent,
    CatalogImportComponent,
    DocumentPreviewComponent,
    CatalogExplanationsComponent,
    QuestionDraftsComponent,
    AiControlsComponent,
    ReportsComponent,
    RouterLink,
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
            <a class="btn" routerLink="/admin/architecture">Architecture</a>
          </nav>
          <div>
            @switch (section()) {
              @case ('roles') {
                <app-catalog-roles />
              }
              @case ('topics') {
                <app-catalog-topics />
              }
              @case ('subtopics') {
                <app-catalog-subtopics />
              }
              @case ('questions') {
                <app-catalog-questions />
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
                <app-document-preview></app-document-preview>
              }
              @case ('explanations') {
                <app-catalog-explanations></app-catalog-explanations>
              }
            }
          </div>
        } @else {
          <p class="skeleton" role="status">Loading…</p>
        }
      </section>
    </app-shell>
  `,
  styles: [
    `
      .admin-menu {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        padding: 12px;
        margin-bottom: 20px;
      }
    `,
  ],
})
export class AdminComponent {
  protected readonly menu: readonly { id: AdminSection; label: string }[] = [
    { id: 'roles', label: 'Roles' },
    { id: 'topics', label: 'Topics' },
    { id: 'subtopics', label: 'Subtopics' },
    { id: 'questions', label: 'Questions' },
    { id: 'drafts', label: 'Add questions' },
    { id: 'import', label: 'Import CSV' },
    { id: 'explanations', label: 'AI explanations' },
    { id: 'ai', label: 'AI switches' },
    { id: 'reports', label: 'Reports' },
  ];
  protected readonly section = signal<AdminSection>('roles');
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
