# Code map

Keep this file in step with the code: when a route, service or screen is added, moved or removed, change it here in the
same commit (`scripts/check-docs.sh` checks routes and services). Paths are under `src/app/`. Endpoints are under `/api/v1`.

## Screens

| Route | Files | Services |
|---|---|---|
| `/dashboard` (also `/`) | `features/dashboard/` | stats, progress |
| `/catalog` | `features/catalog/` | catalog, users, toast |
| `/admin` | `features/admin/` (reuses the import and explanation panels of `features/catalog/`) | catalog, explanations, users, toast |
| `/subjects` | `features/subjects/` | subjects, toast |
| `/subjects/:id` | `features/subject-detail/` | subjects, topics, items, progress, imports, explanations, users, speech, toast |
| `/items/new`, `/items/:id/edit` | `features/item-editor/` | items, topics, media, toast |
| `/items/:id` | `features/item-view/` | items, subjects, topics, progress, toast |
| `/study/:subjectId` | `features/study/` | progress, subjects |
| `/import` | `features/import/` | imports, subjects, topics, progress, toast |
| `/search` | `features/search/` | search, subjects |
| `/settings` | `features/settings/` | settings, theme, toast |

## Services (`core/services/`, models in `core/models/`)

| Service | Calls |
|---|---|
| `catalog` | `/catalog/*`, `/admin/catalog/import`, `/visibility`, `/tracks/{id}`, `/subjects/{id}` |
| `explanations` | `/items/{id}/explanation`, `/admin/catalog/explanations/prefill` and `/status` |
| `imports` | `/imports`, `/imports/{id}`, `.../candidates`, `.../approve` |
| `items` | `/items`, `/items/duplicate-check`, `/topics/{id}/items`, `/subjects/{id}/items` |
| `media` | `/media` |
| `progress` | `/items/{id}/progress`, `/topics/{id}/complete`, `/reviews`, `/reviews/due`, `/sessions` |
| `search` | `/items/search` |
| `settings` | `/settings/llm` |
| `speech` | none (browser Web Speech API) |
| `stats` | `/stats/overview` |
| `subjects` | `/subjects` |
| `theme` | none (localStorage) |
| `toast` | none |
| `topics` | `/subjects/{id}/topics`, `/topics` |
| `users` | `/users/me` |

## Shared

| Folder | Holds |
|---|---|
| `shared/components/` | shell, dialog, confirm-dialog, topic-tree, rich-content, explanation-view, progress-bar, toast-host, coming-soon (unused) |
| `shared/editor/` | Quill image upload and paste handling, editor HTML helpers |
| `shared/util/` | text file download, speech text |
