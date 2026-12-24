# Architecture and decisions

- AI explanations: `ExplanationPanelComponent` (under an opened answer: it asks `GET /items/{id}/explanation` first and only when none is saved calls `POST`, which makes the API write it once with the AI and save it for everyone; a failure shows the API's message with "Try again"; an admin also sees "Rewrite") and `ExplanationViewComponent` (`shared/components/explanation-view`: summary, analogy, key points, numbered steps, highlighted code, real-world example, mistakes, interview tip). The AI is never called for a question the user has not opened, and there is no bulk run: the owner uses a free API key. The content is plain text from the API, drawn with Angular's escaping; only the code example goes through `RichContentComponent` (escaped first). The provider and model are the ones on the Settings page; the key stays on the server.
- Listen to an answer: the speaker icon in an expanded answer reads it aloud with the browser's own text-to-speech (`SpeechService`, Web Speech API: free, nothing is sent anywhere; it reads the answer and then the detailed explanation when one is shown; code blocks are skipped and the icon is hidden in browsers without speech). Starting another answer, collapsing or leaving the page stops it. `shared/util/speech-text.ts` turns the HTML into speakable pieces.
- Topic page popups: `QuickQuestionDialogComponent` (one plain-text question, saved as HTML with `plainTextToHtml`; the full editor is still the way to add formatting, code or images) and `QuestionsCsvDialogComponent` (uses `ImportsService`: the CSV import needs no LLM and saves at once; the sample file is generated in the browser by `downloadTextFile`).
- Catalog explanations: `CatalogExplanationsComponent` (admin-only panel on the Catalog page) starts `POST /admin/catalog/explanations/prefill` and polls `.../status` every 3 s while it runs. The API paces it for a free key, stops at once when AI is off or the key is missing and after repeated failures, and keeps what it saved, so pressing it again continues.
- Catalog: `CatalogService` (`/api/v1/catalog`, admin import) and `UsersService` (`/users/me`, the `admin` flag that shows the import panel). The catalog holds subtopics and starter questions (copied with source `CATALOG`); a copy made with the + button (add to my topics) is independent of later catalog changes. The seed data is in the API repository (`src/main/resources/catalog/*.csv`).
- Progress: `ProgressService` (item progress, subtopic completion, reviews, due cards, resume point) and
  `StatsService` (dashboard numbers). The rating buttons show the next interval with
  `reviewIntervalDays` (`core/models/progress.models.ts`), which mirrors the API's `ReviewScheduler`;
  change both together.
- `ProgressBarComponent` (`shared/components/progress-bar`) is the one progress bar; the dashboard's ring
  and 30-day chart live in `features/dashboard`. The chart has a hover/focus tooltip per day and a table view.

- Images are uploaded to `POST /api/v1/media` (`MediaService`) and stored in the HTML as
  `<img src="/api/v1/media/{id}">`, never base64. `shared/editor/quill-media.ts` wires Quill's image button,
  its uploader (pasted and dropped files) and a paste filter that drops base64 and external images.
  PNG, JPEG, GIF and WebP up to 5 MB; other files get a message without a request.
- Stored HTML is rendered only by `RichContentComponent`: DOMPurify (same rules as the API's jsoup
  sanitiser, images only from `/api/v1/media/`), then highlight.js on code blocks (theme `github-dark`,
  a global style in `angular.json`). The API also sanitises every save.
- Quill 2 writes spaces as `&nbsp;`; the editor's `valueGetter` turns them back into spaces so answers wrap.
- Empty editors are saved as `null`, so an unanswered question shows "No answer yet". The editor helpers
  (`toStoredHtml`, `readEditorHtml`, `parseTags`) are in `shared/editor/editor-html.ts`.
- Toasts: `ToastService.showSuccess` / `showError` for the result of an action (saved, deleted, approved,
  failed); `ToastHostComponent` sits in the shell. Load errors and form validation stay inline.
- Themes: colours are CSS variables in `styles.scss` (`:root` dark, `:root[data-theme=light]` light).
  `ThemeService` stores the choice in this browser's localStorage and sets `data-theme` on `<html>` at
  startup. Use the variables (`--sunken`, `--overlay-1`, `--info-text`, …) instead of hex colours. Code
  blocks stay dark in both themes.
- Search snippets come from the API as `{text, match}` parts and are rendered as text with `<mark>`, never
  as HTML.
- Imports: `ImportsService` (`/api/v1/imports`) and `SettingsService` (`/api/v1/settings/llm`). Imports
  save their questions at once; the page only lists them with the completed checkbox. API keys are never entered or shown in the app: the
  settings page only says whether `ANTHROPIC_API_KEY` / `OPENAI_API_KEY` / `GROQ_API_KEY` is set on the server.
