import { DiagramArrow, DiagramBox } from '../../shared/components/flow-diagram/flow-diagram.component';

/** What the Architecture page shows. Update it with any change to these flows or rules. */
export const SYSTEM_BOXES: DiagramBox[] = [
  { x: 10, y: 20, width: 140, title: 'Browser', note: 'what you use' },
  { x: 230, y: 20, width: 200, title: 'Angular app', note: 'screens only, no AI keys' },
  { x: 520, y: 20, width: 200, title: 'Spring Boot API', note: 'all the rules live here' },
  { x: 800, y: 20, width: 150, title: 'AI providers', note: 'tried in turn' },
  { x: 520, y: 160, width: 200, title: 'PostgreSQL', note: 'catalog, your topics, progress' },
  { x: 230, y: 160, width: 200, title: 'Media folder', note: 'uploaded images' },
];

export const SYSTEM_ARROWS: DiagramArrow[] = [
  { path: 'M150 50H230', says: 'The browser opens the Angular app.' },
  { path: 'M430 50H520', says: 'The app calls the API under /api.', label: { x: 475, y: 42, text: '/api' } },
  { path: 'M720 50H800', says: 'The API asks the AI provider only when a feature needs it.', label: { x: 760, y: 42, text: 'on demand' } },
  { path: 'M620 80V160', says: 'The API reads and writes PostgreSQL.', label: { x: 672, y: 124, text: 'read, write' } },
  { path: 'M560 80V120H330V160', says: 'The API stores images in the media folder.', label: { x: 445, y: 112, text: 'images' } },
];

export const FLOW_BOXES: DiagramBox[] = [
  { x: 10, y: 20, width: 190, title: 'AI, or a document', note: 'roles to questions' },
  { x: 10, y: 120, width: 190, title: 'Admin: import, type', note: 'CSV, Excel, JSON, pasted' },
  { x: 270, y: 20, width: 200, title: 'Admin approves', note: 'hidden until then' },
  { x: 270, y: 120, width: 200, title: 'Shared catalog', note: 'role › topic › subtopic › question' },
  { x: 540, y: 120, width: 180, title: 'Dashboard, Catalog', note: 'pick a role, or + a topic' },
  { x: 790, y: 120, width: 160, title: 'My topics', note: 'your own copy' },
  { x: 790, y: 240, width: 160, title: 'Study', note: 'cards, practice, mock' },
  { x: 540, y: 240, width: 180, title: 'Progress', note: 'done, due, streak' },
];

export const FLOW_ARROWS: DiagramArrow[] = [
  { path: 'M200 50H270', says: 'What the AI writes or a document holds waits for an admin.' },
  { path: 'M200 150H270', says: 'What an admin imports or types is published to the shared catalog at once.' },
  { path: 'M370 80V120', says: 'Approval makes a role, topic, subtopic or question visible.', label: { x: 415, y: 104, text: 'approved' } },
  { path: 'M470 150H540', says: 'Learners see what is visible in the catalog.', label: { x: 505, y: 142, text: 'visible' } },
  { path: 'M720 150H790', says: 'Adding a topic copies it to My topics.', label: { x: 755, y: 142, text: 'copy' } },
  { path: 'M870 180V240', says: 'You study the questions in My topics.' },
  { path: 'M790 270H720', says: 'Studying records progress.' },
  { path: 'M630 240V180', says: 'The dashboard shows the progress.' },
];

export const AI_BOXES: DiagramBox[] = [
  { x: 10, y: 10, width: 150, title: 'AI is asked', note: 'by a button or import' },
  { x: 210, y: 10, width: 150, title: 'Switched on?', note: 'Admin, Settings' },
  { x: 410, y: 10, width: 150, title: 'Under the limit?', note: 'calls per day' },
  { x: 610, y: 10, width: 150, title: 'Providers in turn', note: 'until one answers' },
  { x: 810, y: 10, width: 140, title: 'Saved', note: 'or an error shown' },
];

export const AI_ARROWS: DiagramArrow[] = [
  { path: 'M160 40H210', says: 'First the API checks that the feature is switched on.' },
  { path: 'M360 40H410', says: 'Then that the daily limit is not used up.' },
  { path: 'M560 40H610', says: 'Then it tries the providers that are on until one answers.' },
  { path: 'M760 40H810', says: 'The answer is saved, or an error is shown.' },
];

export const ENVIRONMENTS = [
  { name: 'Local', app: 'localhost:4201', api: '8084', data: 'PostgreSQL on the Mac' },
  { name: 'Docker', app: 'localhost:8088', api: '8093', data: 'PostgreSQL on the Mac' },
  { name: 'Kubernetes', app: 'localhost:8091', api: 'through the app', data: 'PostgreSQL on the Mac' },
];

export const RULES = [
  {
    rule: 'New roles and topics',
    today: 'From “Add roles” or the AI: hidden until an admin approves them. From a CSV import, or a topic an admin adds: visible at once.',
  },
  {
    rule: 'New questions',
    today:
      'Written by the AI or read from a document: hidden until an admin approves them. Imported or typed by an admin: published at once.',
  },
  { rule: 'Adding a topic', today: 'Makes your own copy. Later catalog changes and deletions do not alter it.' },
  { rule: 'Questions added later', today: 'Fetched with “Get new questions” on the Catalog page.' },
  { rule: 'Hiding in the catalog', today: 'Learners no longer see it there; copies already made stay.' },
  { rule: 'AI question writing', today: 'As many as asked for, up to 200 per subtopic; repeats left out. They wait for approval.' },
  {
    rule: 'AI providers',
    today:
      'Every free Gemini model, then Groq, Anthropic, OpenAI. Switched-off and keyless ones are skipped, and a model at its daily limit is skipped for the rest of the day.',
  },
  {
    rule: 'Subtopic explanations',
    today:
      'Written once by the AI when a learner asks, following the prompt under Admin, AI prompts, then shared by everyone. An admin can rewrite one.',
  },
  { rule: 'AI limits', today: 'Each feature can be switched off; calls per day are limited (300 unless changed).' },
  { rule: 'Marking an item done', today: 'Flashcards: three “Good” or “Easy” ratings in a row.' },
  { rule: 'Users and login', today: 'One user and no login, so whoever opens the app is that user.' },
];
