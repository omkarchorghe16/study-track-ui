import { Routes } from '@angular/router';

// Every page is lazy-loaded. A page that is planned but not built yet points at ComingSoonComponent
// (shared/components/coming-soon) with data { heading, phase, summary }.

export const routes: Routes = [
  { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
  {
    path: 'start',
    loadComponent: () => import('./features/start/start.component').then((module) => module.StartComponent),
    title: 'Add a role · StudyTrack',
  },
  {
    path: 'dashboard',
    loadComponent: () => import('./features/dashboard/dashboard.component').then((module) => module.DashboardComponent),
    title: 'Dashboard · StudyTrack',
  },
  {
    path: 'topics',
    loadComponent: () => import('./features/topics/topics.component').then((module) => module.TopicsComponent),
    title: 'Topics · StudyTrack',
  },
  {
    path: 'topics/:id',
    loadComponent: () => import('./features/topic-detail/topic-detail.component').then((module) => module.TopicDetailComponent),
    title: 'Topic · StudyTrack',
  },
  {
    path: 'subtopics/:id/study',
    loadComponent: () => import('./features/subtopic-study/subtopic-study.component').then((module) => module.SubtopicStudyComponent),
    title: 'Study subtopic · StudyTrack',
  },
  {
    path: 'saved',
    loadComponent: () => import('./features/saved/saved.component').then((module) => module.SavedComponent),
    title: 'Saved · StudyTrack',
  },
  {
    path: 'practice',
    loadComponent: () => import('./features/practice/practice.component').then((module) => module.PracticeComponent),
    title: 'Practice · StudyTrack',
  },
  {
    path: 'interview/:id',
    loadComponent: () => import('./features/practice/interview.component').then((module) => module.InterviewComponent),
    title: 'Mock interview · StudyTrack',
  },
  {
    path: 'practice/:id',
    loadComponent: () => import('./features/practice/practice-attempt.component').then((module) => module.PracticeAttemptComponent),
    title: 'Practice test · StudyTrack',
  },
  {
    path: 'notes',
    loadComponent: () => import('./features/notes/notes.component').then((module) => module.NotesComponent),
    title: 'Notes · StudyTrack',
  },
  {
    path: 'documents',
    loadComponent: () => import('./features/documents/documents.component').then((module) => module.DocumentsComponent),
    title: 'Documents · StudyTrack',
  },
  {
    path: 'documents/:id',
    loadComponent: () => import('./features/documents/document-view.component').then((module) => module.DocumentViewComponent),
    title: 'Document · StudyTrack',
  },
  {
    path: 'catalog',
    loadComponent: () => import('./features/catalog/catalog.component').then((module) => module.CatalogComponent),
    title: 'Catalog · StudyTrack',
  },
  {
    path: 'admin',
    loadComponent: () => import('./features/admin/admin.component').then((module) => module.AdminComponent),
    title: 'Admin · StudyTrack',
  },
  {
    path: 'admin/architecture',
    loadComponent: () => import('./features/admin/architecture.component').then((module) => module.ArchitectureComponent),
    title: 'Architecture · StudyTrack',
  },
  {
    path: 'items/new',
    loadComponent: () => import('./features/item-editor/item-editor.component').then((module) => module.ItemEditorComponent),
    title: 'New item · StudyTrack',
  },
  {
    path: 'items/:id/edit',
    loadComponent: () => import('./features/item-editor/item-editor.component').then((module) => module.ItemEditorComponent),
    title: 'Edit item · StudyTrack',
  },
  {
    path: 'items/:id',
    loadComponent: () => import('./features/item-view/item-view.component').then((module) => module.ItemViewComponent),
    title: 'Item · StudyTrack',
  },
  {
    path: 'study/:topicId',
    loadComponent: () => import('./features/study/study.component').then((module) => module.StudyComponent),
    title: 'Study · StudyTrack',
  },
  {
    path: 'import',
    loadComponent: () => import('./features/import/import.component').then((module) => module.ImportComponent),
    title: 'Import · StudyTrack',
  },
  {
    path: 'search',
    loadComponent: () => import('./features/search/search.component').then((module) => module.SearchComponent),
    title: 'Search · StudyTrack',
  },
  {
    path: 'settings',
    loadComponent: () => import('./features/settings/settings.component').then((module) => module.SettingsComponent),
    title: 'Settings · StudyTrack',
  },
  { path: '**', redirectTo: 'dashboard' },
];
