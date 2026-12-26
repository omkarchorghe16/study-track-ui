# Code map

Keep this file in step with the code: when a route, service or screen is added, moved or removed, change it here in the
same commit (`scripts/check-docs.sh` checks routes and services). Paths are under `src/app/`. Endpoints are under `/api/v1`.

## Screens

| Route | Files | Services |
|---|---|---|
| `/dashboard` (also `/`) | `features/dashboard/` (`widget-order.ts`: the user's order; study time counted by `core/services/study-time.service.ts`) | stats (with study goal), progress |
| `/start` | `features/start/` (role picker, also shown on an empty dashboard) | catalog |
| `/catalog` | `features/catalog/` | catalog, users, toast |
| `/admin/architecture` | `features/admin/architecture.component.ts` (content in `architecture.content.ts`, drawn by `flow-diagram.component.ts`) | users |
| `/admin` | `features/admin/` (reuses the import and explanation panels of `features/catalog/`) | catalog, catalog-drafts, explanations, users, toast |
| `/topics` | `features/topics/` | topics, toast |
| `/topics/:id` | `features/topic-detail/` | topics, subtopics, items, progress, imports, explanations, users, speech, toast |
| `/subtopics/:id/study` | `features/subtopic-study/` (reuses the explanation panel of `features/topic-detail/`) | subtopics, items, progress, explanations, discussions, toast |
| `/saved` | `features/saved/` | items |
| `/notes` | `features/notes/` (`quick-notes.component.ts`: own notes in square tiles, every line a to-do with its checkbox, saved as written) | notes, items |
| `/documents`, `/documents/:id` | `features/documents/` (upload several, one card per file, Rearrange groups them by role and topic; `word-view.component.ts` draws a Word file with `docx-preview` on the reading page, in a new tab) | documents, users |
| `/practice`, `/practice/:id`, `/interview/:id` | `features/practice/` | practice, topics, subtopics, items, toast |
| `/items/new`, `/items/:id/edit` | `features/item-editor/` | items, subtopics, media, toast |
| `/items/:id` | `features/item-view/` | items, topics, subtopics, progress, toast |
| `/study/:topicId` | `features/study/` | progress, topics |
| `/import` | `features/import/` (`document-preview.component.ts` reads a Word or PDF file and saves its questions; admin only) | catalog, imports, topics, subtopics, progress, users, toast |
| `/search` | `features/search/` | search, topics |
| `/settings` | `features/settings/` | settings, theme, toast |

## Services (`core/services/`, models in `core/models/`)

| Service | Calls |
|---|---|
| `catalog` | `/catalog/*`, `/admin/catalog/import`, `/documents/preview`, `/visibility`, `/tracks/{id}`, `/topics/{id}`, `/catalog/preferred-roles` |
| `documents` | `/documents` |
| `notes` | `/notes` |
| `explanations` | `/items/{id}/explanation`, `/admin/catalog/explanations/prefill` and `/status` |
| `imports` | `/imports`, `/imports/{id}`, `.../candidates`, `.../approve` |
| `items` | `/items`, `/items/duplicate-check`, `/subtopics/{id}/items`, `/topics/{id}/items` |
| `media` | `/media` |
| `progress` | `/items/{id}/progress`, `/subtopics/{id}/complete`, `/reviews`, `/reviews/due`, `/sessions` |
| `search` | `/items/search` |
| `settings` | `/settings/llm`, `/settings/llm/providers` |
| `speech` | none (browser Web Speech API) |
| `stats` | `/stats/overview` |
| `topics` | `/topics` |
| `theme` | none (localStorage) |
| `toast` | none |
| `subtopics` | `/topics/{id}/subtopics`, `/subtopics` |
| `users` | `/users/me` |

## Shared

| Folder | Holds |
|---|---|
| `shared/ui/` | error-banner, empty-state |
| `core/http/` | http-policy interceptor (retry, timeout, one copy of identical reads, short cache) |
| `shared/components/` | shell, dialog, confirm-dialog, subtopic-tree, choice-list (multiple choice), rich-content, explanation-view, progress-bar, toast-host, coming-soon (unused) |
| `shared/editor/` | Quill image upload and paste handling, editor HTML helpers |
| `shared/util/` | text file download, speech text |

"Add questions" runs through `core/services/question-writer.service.ts`. Who sees edit and delete controls comes from `core/services/admin-access.service.ts`. Minimised menus are remembered by `core/services/layout-preferences.service.ts`. Writing a role's pending topics and questions is shown by `features/admin/writing-progress.component.ts` on the Roles and topics tab, and `core/services/writing-status.service.ts` follows the jobs for it and for the sidebar's `shared/components/notifications/`. Short lists page with `shared/ui/pager.component.ts`. The sidebar study timer is in `core/services/focus-timer.service.ts`; the Ctrl/⌘K palette (`shared/components/command-palette/`) uses the search and topics services. It is the only way into search (the sidebar has no Search item) and links to `/search` for filters. On `/admin`, "Add questions" publishes at once and "Roles and topics" approves new ones. The Subtopics tab lists every subtopic with a search over role, topic and name; "Add question" (`add-question-dialog.component.ts`) writes one by hand; "Generate questions" asks how many in `generate-questions-dialog.component.ts`. Catalog questions are not listed there.
