---
applyTo: "**"
---

# Project rules: StudyTrack Angular app

Repository-specific rules. The shared rules in the other `.github/instructions/` files (managed by
dev-standards) also apply; where this file is more specific, it wins. Edit this file here.

## Database

Local and dev (Docker, and Kubernetes namespace `dev`) use one database: `study_track` on the Mac's PostgreSQL.
Never create another one in Docker or Kubernetes (no database service, StatefulSet or volume).

## Backend

- `study-track-api` (8084) is the only backend. Services call relative `/api/v1/...` paths;
  `proxy.conf.json` sends `/api` to `http://localhost:8084`. Never put a host in a service URL.
- `environment.apiDocsBaseUrl` is only for links that open on the API itself (Swagger UI).
- There is no authentication; the API acts as its configured user (1). Never send a user id.
- In Docker and Kubernetes the app is served by nginx (`nginx/default.conf.template`, `Dockerfile`), which forwards `/api` and the API
  docs to `API_UPSTREAM`; keep the app calling relative `/api` paths so it needs no host or CORS setting. nginx keeps the browser's
  `Host` (with port) when it forwards, because the API compares it with `Origin`; do not change that to `$host`. The proxy timeout
  (300 s) and upload limit (25 MB) match AI explanations and 20 MB imports; change them together with the API and the ingress
  annotations in `k8s/ingress.yaml`. The k8s scripts refuse any `kubectl` context other than `docker-desktop`.
- Show failures with `apiErrorMessage` (`core/services/api-error.ts`). `core/http/http-policy.interceptor.ts` retries and
  times out reads, sends identical ones once and keeps the catalog's tracks and subtopic trees for a minute.

## Components

- Reuse `ShellComponent` for every product page; it owns the main navigation, skip link and
  `#main-content` landmark.
- New components use the current APIs: `inject()`, `signal()`/`computed()`, `input()`, `@if`/`@for`
  with `track`. A template over about 40 lines goes in its own `.html` and styles over about 6 lines in a `.scss`.
  Above about 300 lines, move loading and saving into a store the page provides (`TopicQuestionsStore`) or split off a part.
- The app runs without zone.js: the screen follows signals, so anything a template reads that can change is a signal,
  form fields included. `withComponentInputBinding()` binds route params and route data to inputs of the same name.
- Keep each component's styles under the 4 kB budget; shared look lives in `src/styles/`, one file per area.

- A load failure is `<app-error-banner>` and an empty list `<app-empty-state>` (`shared/ui/`).
- A new screen goes in `SCREENS` (`e2e/support.ts`) and its backend calls get a stub there with made-up data only.
- Modals use `DialogComponent` (native `<dialog>`: focus trap, Escape, backdrop); confirm destructive
  actions with `ConfirmDialogComponent`. Shared button, field and badge classes live in `src/styles/` (`_buttons`, `_controls`, `_layout`).
- Render stored HTML only through `RichContentComponent`, which cleans it with DOMPurify before
  trusting it; never call `bypassSecurityTrustHtml` anywhere else. Keep its allowed tags in step with
  the API's `HtmlSanitizer`. `allowInlineImages` (raster `data:` pictures) is only for documents shown from their file (the Word preview on `/admin`, `/documents/:id`). Its styles are unencapsulated (inserted HTML has no scoping attributes), so
  every selector there starts with `app-rich-content`.
- Editors that accept images use `mediaEditorModules` (`shared/editor/quill-media.ts`): images are
  uploaded through `MediaService` and referenced as `/api/v1/media/{id}`, never base64.
- Rich text uses ngx-quill (`format="html"` with the editor's `valueGetter`, see `ItemEditorComponent`).
  Quill's theme CSS is a global style in `angular.json`; `quill-delta` is an allowed CommonJS dependency.
- The catalog (`features/catalog`, `CatalogService`) is shared and read-only for users; admin tools (visibility, CSV upload, explanations) live on `/admin` (`features/admin`), shown when `AdminAccessService.isAdmin()` is true. That service is the only one that asks, and `adminGuard` keeps others off admin routes. Never hide an admin-only action by UI alone: the API answers 403 and the message is shown.
- Audio uses the browser's Web Speech API through `SpeechService` only (no external TTS service, no API key). Every place that shows an answer gets an `<app-listen-button>` pointed at the element with the words; it highlights them as they are read. Mark what must not be read with `data-reading="skip"`.
- AI explanations come from the API as plain-text JSON (`ExplanationContent`), shared by all users and written by the AI only when none is saved. Look one up (`GET`) when a question is opened and call `POST` only when there is none; never call it for questions the user has not opened and never add a bulk run (the owner uses a free API key); the only exception is the admin's explicit "AI explanations for the catalog" button on the Catalog page. Draw them with `ExplanationViewComponent` only, never as HTML, and keep the code example going through `RichContentComponent` after escaping. Never call an AI provider or hold a key in the app; show the API's message on 409 and 424.
- Lessons (`LessonsService`, the AI's explanation of a topic or subtopic) follow the same rules: `GET` when a subtopic is opened, `POST` only on the learner's press of "Explain with AI" or an admin's Rewrite, drawn by `LessonViewComponent` only. `POST` starts the writing on the server and must not be cancelled when the page is left; while the state is `WRITING`, ask with `GET` every few seconds until the panel closes.
- The topic page has no edit or import; "Add question" opens the editor (`/items/new`) for a question of the user's own. Rich text, images and code are written in `ItemEditorComponent`; Word and PDF files are read on `/import` and CSV files on `/admin`, both by an admin.
- Reference pages: `TopicsComponent` (list + dialog), `TopicDetailComponent` (two panes, selection
  in the query string), `ItemEditorComponent` (form with editors).
- Show progress with `ProgressBarComponent` (role `progressbar`, labelled). Item status uses the global
  `.status-pill` classes. Charts follow the dataviz rules: one hue for one series, no legend for a single
  series, a tooltip on hover and keyboard focus, and a table view.
- The resume point is saved (best effort, errors ignored) when an item opens and when a subtopic is
  selected. Rating-interval hints use `reviewIntervalDays`, which must match the API's `ReviewScheduler`.
- Colours: use the CSS variables from `src/styles/_theme.scss`, never hex colours, so every theme works; tint with
  `color-mix(in srgb,var(--primary) 12%,transparent)`. Add a new variable to the `:root` and
  `:root[data-theme=light]` blocks there and to every palette in `src/styles/_palettes.scss`.
- Report the result of an action (save, delete, approve, a failed quick action) with `ToastService`; keep
  load errors and form errors inline with `apiErrorMessage`.
- Keyboard shortcuts (study mode) must ignore keys while typing in a field, with modifier keys, or inside
  an open dialog, and be shown on the page and in `aria-keyshortcuts`.
- Imports run in the background on the API. Poll `GET /imports/{id}` with an RxJS `timer` that stops
  when the job is no longer running and when the component is destroyed. Never ask for, store or show
  an LLM API key in the app; keys live only in the API's environment.

## Routes

- Every route is lazy-loaded (`loadComponent`) in `app.routes.ts`.
- Pages live in `features/<feature>/<feature>.component.ts`. A page for admins only gets `canActivate: [adminGuard]`.

## Models

- Typed API models live in `core/models/<area>.models.ts`, one HTTP service per backend area in
  `core/services/<area>.service.ts`.
- `npm run check:contract` compares every call and its types with `contract/openapi.json`, the committed copy of the API's
  document. After an API change, run it with `-- --update` and commit the copy.

## Tests and verification

- Verify with `npx ng build` (no errors or budget warnings), `npm run typecheck` and `npm test`
  (Vitest through `@angular/build:unit-test`; specs sit next to the code), plus `npm run lint:all`,
  `npm run check:contract`, `npm run test:coverage` (thresholds in `angular.json`) and `npm run e2e`. CI runs them all.
- A page's spec uses `openPage` (`src/testing/page.ts`): made-up answers by path, controls by what the user reads.
- A change to `nginx/` is checked with `bash scripts/check-headers.sh <image>`. The page's `Content-Security-Policy` allows
  the app's own files only: no inline script and no other host.
- For pages that call the API, load them with `study-track-api` running and once with it stopped,
  to check the error message.

## Documentation

`docs/INDEX.md` says which file to update. A changed layer, technology, main flow or content rule changes
`docs/architecture.md` and `features/admin/architecture.content.ts` together. A new or moved route or service changes `docs/code-map.md` in the same
commit; run `bash scripts/check-docs.sh`.

## Look

- Sizes, spacing and corners: `src/styles/_tokens.scss`. Buttons: `src/styles/_buttons.scss`. Titles (`h1` to `h4`) take
  their size from `src/styles/_typography.scss`; a page does not set it.
- `btn-edit` (edit) and `btn-success` (add) are two looks the user asked for, on top of the shared three.
- `npm run check:ui` (part of `lint:all`) enforces this.
