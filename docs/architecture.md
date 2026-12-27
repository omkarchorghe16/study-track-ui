# Architecture and decisions

How the Angular app is built and why. The API's side (feature packages, database, AI providers, content approval) is in
`study-track-api`, `docs/architecture.md`. An admin sees a shorter version in the app at `/admin/architecture`; its text
is in `features/admin/architecture.content.ts`, so change both together.

## The system

```mermaid
flowchart LR
  user([Learner or admin]) --> browser
  subgraph browser[Browser]
    app[Angular app]
    worker[Service worker<br/>offline reading]
    app --- worker
  end
  browser -->|same origin| web[nginx<br/>ng serve when developing]
  web -->|/api, API docs| api[study-track-api<br/>Spring Boot]
  api --> db[(PostgreSQL<br/>study_track)]
  api --> media[/Media folder/]
  api -->|only when a feature needs it| ai[AI providers]
```

The app calls relative `/api/v1` paths only. The server in front of it forwards them, so there is no CORS setting and no
host name in the code. The app holds no AI key and never calls an AI provider.

## Technologies

| Area | Choice | Notes |
|---|---|---|
| Framework | Angular 22, TypeScript 6, RxJS 7 | Standalone components, signals, lazy routes |
| Change detection | Signals, no zone.js | `OnPush` by default |
| Styles | SCSS, CSS variables | Tokens, palettes and buttons in `src/styles/` |
| Editor | Quill 2 through ngx-quill | Loaded only by pages that edit |
| Stored HTML | DOMPurify, highlight.js | One component: `RichContentComponent` |
| Files | docx-preview, read-excel-file | Word reading page, Excel question import |
| Offline | Angular service worker | Built app only, not `ng serve` |
| Tests | Vitest, Playwright, axe | Browser tests use a stubbed API |
| Serving | nginx in Docker | Also forwards `/api` and sends the security headers |

## Layers

```mermaid
flowchart TD
  routes[app.routes.ts<br/>one lazy page per route] --> features[features/*<br/>pages and their own parts]
  features --> shared[shared/*<br/>shell, dialogs, editor, ui, util]
  features --> services[core/services/*<br/>one per API area]
  shared --> services
  services --> models[core/models/*<br/>typed API shapes]
  services --> interceptor[core/http<br/>http-policy interceptor]
  interceptor --> api[/api/v1/]
```

- Pages and shared components never use `HttpClient` or build a URL; services do.
- `core` does not import from `features`, and from `shared` only helpers without state of the app (`reading-text.ts`, `reading-highlight.ts`).
- State a page owns is in its signals. State that outlives a page is in a root service: `QuestionWriterService` (AI
  question writing), `WritingStatusService` (roles being written), `FocusTimerService`, `StudyTimeService`, `ThemeService`.
- Browser storage holds display choices only (theme, text size, reading speed, menu and widget layout), never study data.

## What happens to a call

```mermaid
flowchart TD
  call[Service call] --> kind{GET?}
  kind -->|no| write[Sent once, never retried<br/>clears what was kept]
  kind -->|yes| kept{Kept in the last minute?}
  kept -->|yes| copy[Answer from memory]
  kept -->|no| running{Same read already running?}
  running -->|yes| join[Share its answer]
  running -->|no| send[Send, 45 s limit<br/>on 0, 502, 503, 504 try twice more]
  write --> result{Worked?}
  send --> result
  result -->|yes| show[Signal set, page updates]
  result -->|no| error[apiErrorMessage<br/>banner or toast]
```

`core/http/http-policy.interceptor.ts` does this. Only the catalog's role list (`/catalog/tracks`) is kept for a minute.
Writes are never timed out, because an AI answer can take minutes.

## How a learner studies

```mermaid
flowchart LR
  role[Pick roles<br/>/start, dashboard] --> catalog[Catalog<br/>approved topics]
  catalog -->|+ copies the topic| mine[My topics]
  mine --> page[Topic page<br/>one question at a time]
  mine --> cards[Flashcards<br/>due, then new]
  mine --> test[Practice test,<br/>mock interview]
  page --> progress[Progress]
  cards --> progress
  test --> progress
  progress --> dashboard[Dashboard<br/>today, streak, goal]
```

## An AI explanation

```mermaid
sequenceDiagram
  actor L as Learner
  participant P as ExplanationPanel
  participant A as API
  participant AI as AI provider
  L->>P: opens the explanation
  P->>A: GET /items/{id}/explanation
  alt already saved
    A-->>P: saved explanation
  else none yet
    P->>A: POST /items/{id}/explanation
    A->>AI: one call
    AI-->>A: structured answer
    A->>A: save it for everyone
    A-->>P: explanation, or a message to show
  end
  P-->>L: drawn as text, code cleaned first
```

## Decisions

### AI and audio

- **Explanations are written once and shared.** The AI is asked only for a question someone opens, because the owner uses
  a free key. The one exception is the admin's "AI explanations" section (`CatalogExplanationsComponent`), which starts
  `POST /admin/catalog/explanations/prefill` and polls `.../status` every 3 s. The API paces it, stops when AI is off or
  after repeated failures, and keeps what it saved, so pressing it again continues.
- **Explanations are text, not HTML.** `ExplanationViewComponent` draws them with Angular's escaping; only the code
  example goes through `RichContentComponent`, escaped first.
- **A lesson explains a subtopic before its questions** (`LessonPanelComponent`). It is saved and shared like an explanation,
  but written as a list of sections, because an admin's prompt decides what they are. The API fixes the kinds of section, and
  `LessonViewComponent` draws each. The AI gives a diagram as arrows only; `lesson-diagram.ts` places the boxes.
- **A lesson is written in the background.** `POST` only starts it, and the panel asks for the state every 3 s while it is
  open. The writing goes on when the page is left, so the answer is there on coming back.
- **Reading aloud uses the browser** (`SpeechService`, Web Speech API): free, nothing is sent by the app. The words are taken
  from the page (`reading-text.ts`), so each has a place there: the paragraph is outlined, its sentence tinted and the word being
  spoken highlighted (`reading-highlight.ts`, CSS custom highlights), and the page scrolls along. A voice that does not report
  its words leaves only the sentence highlighted. Code is skipped. Leaving the page, starting another answer or a change of the
  words stops it. `ListenButtonComponent` is the one button for it, hidden where speech is missing.
- **Keys stay on the server.** The Settings page only says whether each provider's key is set.

### Content

- **The catalog is shared; a topic added from it is the user's own copy.** Later catalog changes do not alter the copy.
- **What the AI writes, and what is read from a document, waits for approval.** What an admin types or imports from CSV,
  Excel, JSON or pasted notes is published at once, because the admin has just seen it.
- **Images are uploaded, never base64.** `POST /media` stores them and the HTML holds `/api/v1/media/{id}`.
  `shared/editor/quill-media.ts` handles the button, paste and drop, and removes external images. PNG, JPEG, GIF and WebP
  up to 5 MB.
- **Stored HTML is cleaned twice:** by the API on every save (jsoup) and by `RichContentComponent` before it is shown
  (DOMPurify). Keep both lists of allowed tags the same.
- Quill writes spaces as `&nbsp;`; the editor's `valueGetter` turns them back so answers wrap. An empty editor is saved as
  `null`, so the question shows "No answer yet" (`shared/editor/editor-html.ts`).
- Search snippets arrive as `{text, match}` parts and are drawn as text with `<mark>`, never as HTML.

### Look and messages

- **Colours are CSS variables**, set for dark and light in `styles/_theme.scss` and per theme in `styles/_palettes.scss`.
  A small script, `public/theme-init.js`, sets the theme before the first paint; `ThemeService` keeps it afterwards. Code stays dark.
- **The result of an action is a toast** (`ToastService`); load errors and form errors stay on the page.
- `ProgressBarComponent` is the one progress bar. The 30-day chart has a tooltip per day and a table view.

### Progress and offline

- Flashcards show no rating: "Got it" records a successful review. `reviewIntervalDays`
  (`core/models/progress.models.ts`) must match the API's `ReviewScheduler`.
- The service worker (`ngsw-config.json`) keeps the app and topics, subtopics, items, catalog, statistics, reviews and
  images, documents, notes and practice already read, for up to 14 days. Nothing can be saved offline. Once there is a
  login, signing out must also empty what the browser kept.

### Security in the browser

- `nginx/security-headers.conf` is sent with every answer. A `location` that adds a header of its own must include it
  again, because nginx then drops the inherited ones.
- The page's `Content-Security-Policy` allows scripts from the app itself only, none inline, so the theme script is a file
  and the build does not inline critical CSS. Inline styles stay allowed: Angular writes them. It is set on `index.html`
  only, because Swagger UI needs inline scripts.
- `adminGuard` keeps the admin pages from others and `AdminAccessService` hides admin controls. Both are for clarity; the
  API is what refuses.

## Quality gates

| Check | Where | Limit |
|---|---|---|
| Lint, format, shared look | `npm run lint:all` | No warnings |
| Types | `npm run typecheck` | Strict, nothing unused |
| Calls and models match the API | `npm run check:contract` | Every call in `core/services`, against `contract/openapi.json` |
| Size | `npx ng build` | First load 500 kB, a component's styles 4 kB |
| Unit tests | `npm run test:coverage` | Thresholds in `angular.json`, only ever raised |
| Every screen opens, main paths, WCAG 2.1 AA in dark and light | `npm run e2e` | No errors |
| Docs | `bash scripts/check-docs.sh` | Routes, services and links |
| Security headers | CI, `scripts/check-headers.sh` | On every page and file of the built image |
| Dependencies and image | CI, Trivy | No high or critical finding with a fix |

## Known limits

There is no login: everyone who can open the app is user 1, an admin. The open technical points, with priorities, are in
`study-track-api`, `docs/ROADMAP.md`, "Technical review".
