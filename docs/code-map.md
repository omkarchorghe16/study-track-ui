# Code map

Keep this file in step with the code: when a route, service or screen is added, moved or removed, change it here in the
same commit (`scripts/check-docs.sh` checks routes and services). Paths are under `src/app/`. Endpoints are under `/api/v1`.

## Screens

| Route | Files | Services |
|---|---|---|
| `/dashboard` (also `/`) | `features/dashboard/` (`widget-order.ts`: the user's order; study time counted by `core/services/study-time.service.ts`) | stats (with study goal), progress |
| `/start` | `features/start/` (role picker, also shown on an empty dashboard) | catalog |
| `/catalog` | `features/catalog/` | catalog, users, toast |
| `/admin/architecture` | `features/admin/architecture.component.ts` (content in `architecture.content.ts`, drawn by `shared/components/flow-diagram/`) | users |
| `/admin` | `features/admin/` (reuses the import and explanation panels of `features/catalog/`) | catalog, catalog-drafts, explanations, users, toast |
| `/topics` | `features/topics/` | topics, toast |
| `/topics/:id` | `features/topic-detail/` (`lesson-panel.component.ts`: what to read about a subtopic; `lesson-diagram.ts` places the boxes of its diagrams) | topics, subtopics, lessons, items, progress, imports, explanations, users, speech, toast |
| `/subtopics/:id/study` | `features/subtopic-study/` (reuses the explanation panel of `features/topic-detail/`) | subtopics, items, progress, explanations, discussions, toast |
| `/saved` | `features/saved/` | items |
| `/notes` | `features/notes/` (`quick-notes.component.ts`: own notes and to-do lists in square tiles, typed or spoken, one checkbox before the title for completed, saved as written) | notes, dictation, items |
| `/documents`, `/documents/:id` | `features/documents/` (upload several, one card per file, Rearrange groups them by role and topic; `word-view.component.ts` draws a Word file with `docx-preview` on the reading page, in a new tab) | documents, users |
| `/practice`, `/practice/:id`, `/interview/:id` | `features/practice/` | practice, topics, subtopics, items, toast |
| `/items/new`, `/items/:id/edit` | `features/item-editor/` | items, subtopics, media, toast |
| `/items/:id` | `features/item-view/` | items, topics, subtopics, progress, toast |
| `/study/:topicId` | `features/study/` | progress, topics |
| `/import` | `features/import/` (`document-preview.component.ts` reads a Word or PDF file and shows its questions, clearly worded, and saves them; admin only) | catalog, imports, topics, subtopics, progress, users, toast |
| `/search` | `features/search/` | search, topics |
| `/settings` | `features/settings/` | settings, theme, toast |

## Services (`core/services/`, models in `core/models/`)

| Service | Calls |
|---|---|
| `admin-access` | none (whether the user is an admin, through `users`) |
| `admin` | `/admin/catalog/subtopics`, `/questions`, `/drafts/pending`, `/drafts/approve`, `/tracks/approve`, `/topics/approve`, `/admin/ai/prompts`, `/admin/reports` |
| `catalog-drafts` | `/admin/catalog/subtopics/{id}/drafts`, `/questions/preview`, `/questions/import`, `/topics/{id}/coverage`, `/questions/extract`, `/subtopics/missing`, `/import-prompt` |
| `catalog` | `/catalog/*`, `/admin/catalog/import`, `/documents/preview`, `/visibility`, `/tracks/{id}`, `/topics/{id}`, `/catalog/preferred-roles` |
| `discussions` | `/discussions` |
| `documents` | `/documents` |
| `explanations` | `/items/{id}/explanation`, `/admin/catalog/explanations/prefill` and `/status` |
| `focus-timer` | none (the sidebar study timer) |
| `imports` | `/imports`, `/imports/{id}`, `.../candidates`, `.../approve` |
| `items` | `/items`, `/items/duplicate-check`, `/subtopics/{id}/items`, `/topics/{id}/items` |
| `layout-preferences` | none (localStorage) |
| `lessons` | `/topics/{id}/lesson` |
| `media` | `/media` |
| `notes` | `/notes` |
| `practice` | `/practice` |
| `progress` | `/items/{id}/progress`, `/subtopics/{id}/complete`, `/reviews`, `/reviews/due`, `/sessions` |
| `question-writer` | none (runs AI writing through `catalog-drafts`, one subtopic at a time) |
| `search` | `/items/search` |
| `settings` | `/settings/llm`, `/settings/llm/providers`, `/settings/llm/usage` |
| `speech` | none (browser Web Speech API) |
| `dictation` | none (browser speech recognition; words only, no sound is kept) |
| `stats` | `/stats/overview`, `/stats/activity`, `/stats/study-time`, `/study-goal` |
| `study-time` | none (counts study time and sends it through `stats`) |
| `subtopics` | `/topics/{id}/subtopics`, `/subtopics` |
| `theme` | none (localStorage) |
| `toast` | none |
| `topics` | `/topics` |
| `users` | `/users/me` |
| `writing-status` | none (follows the roles being written through `catalog`) |

## Shared

| Folder | Holds |
|---|---|
| `shared/ui/` | error-banner, empty-state, listen-button (reads a part of the page aloud), pager, youtube-link |
| `core/guards/` | admin guard for `/admin` and `/admin/architecture` |
| `core/http/` | http-policy interceptor (retry, timeout, one copy of identical reads, short cache) |
| `shared/components/` | shell, dialog, confirm-dialog, subtopic-tree, choice-list (multiple choice), rich-content, explanation-view, flow-diagram, progress-bar, toast-host |
| `shared/editor/` | Quill image upload and paste handling, editor HTML helpers |
| `shared/util/` | what is read aloud and its highlight (`reading-*.ts`), what is copied (`copy-content.ts`), code as HTML, word matching for search boxes, study hours |

"Add questions" runs through `core/services/question-writer.service.ts`. Who sees edit and delete controls comes from `core/services/admin-access.service.ts`. Minimised menus are remembered by `core/services/layout-preferences.service.ts`. Writing a role's pending topics and questions is shown on the Roles and Topics tabs, and `core/services/writing-status.service.ts` follows the jobs for it and for the sidebar's `shared/components/notifications/`. Short lists page with `shared/ui/pager.component.ts`. The sidebar study timer is in `core/services/focus-timer.service.ts`; the Ctrl/⌘K palette (`shared/components/command-palette/`) uses the search and topics services. It is the only way into search (the sidebar has no Search item) and links to `/search` for filters. On `/admin`, questions the AI writes wait for approval; imported and hand-written ones are published at once. The Subtopics tab lists every subtopic with a search over role, topic and name; "Add question" (`add-question-dialog.component.ts`) writes one by hand; "Generate questions" asks how many in `generate-questions-dialog.component.ts`. On the Questions tab, "Edit" on a waiting or found question opens `edit-question-dialog.component.ts` (texts, difficulty, multiple-choice options and the right one). Catalog questions are not listed there.
