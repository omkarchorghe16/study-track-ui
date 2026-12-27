import { ReportsComponent } from './reports.component';
import { AiControlsComponent } from './ai-controls.component';
import { AiPromptsComponent } from './ai-prompts.component';
import { CatalogQuestionsComponent } from './catalog-questions.component';
import { CatalogRolesComponent } from './catalog-roles.component';
import { CatalogSubtopicsComponent } from './catalog-subtopics.component';
import { CatalogTopicsComponent } from './catalog-topics.component';
import { Component, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ShellComponent } from '../../shared/components/shell/shell.component';
import { CatalogExplanationsComponent } from '../catalog/catalog-explanations.component';
import { CatalogImportComponent } from '../catalog/catalog-import.component';
import { QuestionDraftsComponent } from './question-drafts.component';

type AdminSection = 'roles' | 'topics' | 'subtopics' | 'questions' | 'drafts' | 'import' | 'explanations' | 'ai' | 'prompts' | 'reports';

/** Admin tools, chosen from a menu at the top. `adminGuard` keeps others out; the API checks the right on every call. */
@Component({
  selector: 'app-admin',
  standalone: true,
  imports: [
    ShellComponent,
    CatalogRolesComponent,
    CatalogTopicsComponent,
    CatalogSubtopicsComponent,
    CatalogQuestionsComponent,
    CatalogImportComponent,
    CatalogExplanationsComponent,
    QuestionDraftsComponent,
    AiControlsComponent,
    AiPromptsComponent,
    ReportsComponent,
    RouterLink,
  ],
  templateUrl: './admin.component.html',
  styleUrl: './admin.component.scss',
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
    { id: 'prompts', label: 'AI prompts' },
    { id: 'reports', label: 'Reports' },
  ];
  protected readonly section = signal<AdminSection>('roles');
}
