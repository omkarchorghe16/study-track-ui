# Screens

| Route | Screen | State |
|---|---|---|
| `/start` | "Who are you preparing to be?": pick one or more roles (saved per user in `/catalog/preferred-roles`, highlighted, named under "Your roles" beside the search box, listed first here, in the Catalog's role dropdown under "Your roles", and their topics are listed first), tick a role's topics, add them all. Shown on the dashboard while there are no topics, and on the dashboard always, where picking a role only saves it (no topics offered); "Add a role" in the Catalog opens `/start` | live |
| `/dashboard` (also `/`) | Widgets the user can reorder ("Arrange widgets"; kept in this browser): an ordered "Today" list (due cards, new questions) beside the study goal (`/study-goal`), overall progress ring, "Continue where you left off" (`GET /api/v1/sessions/recent`), due and new cards with the streak, the last 12 weeks and the 30-day chart (each day shows reviews and study time on hover or focus; `/stats/activity`), progress per topic. Links go to topic pages and flashcards only. Study time is counted while a study page is in front and in use (`POST /stats/study-time`). The role picker sits above (`GET /api/v1/stats/overview`) | live |
| `/catalog` | Shared catalog: pick a track (Full-Stack Java, Python, Angular, React, …), see its topics with subtopic and question counts, and press + to add a topic (copies the topic, all its subtopics and the starter questions with answers; shows "Added · Open" afterwards). (`GET /api/v1/catalog/*`, `POST /api/v1/catalog/topics/{id}/enroll`) | live |
| `/admin/architecture` | Admins only: diagrams of the content flow, the system and an AI call, the business rules in force and where the app runs. Update `architecture.content.ts` when these change | live |
| `/admin` | Admins only, with a menu across the top: show or hide catalog tracks and topics; import catalog CSV (`track,topic,subtopic_path`, optionally `question,answer,difficulty`); pre-fill the catalog's AI explanations (`/api/v1/admin/catalog/*`, `GET /api/v1/users/me`). Add questions: AI writes them per catalog subtopic (`/admin/catalog/subtopics/{id}/drafts`), to await approval. Four approval tabs, each listing what waits first (newest first) with select all, Approve selected and Approve all. **Roles:** every role, five a page, with a find box that filters as you type; Approve or Hide; "Add roles" opens a wide popup of listed roles by department (`GET /admin/catalog/roles`) with select-all checkboxes, and a box that asks the AI for more (`POST /admin/catalog/roles/suggestions`); "Generate topics" for a role without any (`POST /admin/catalog/writing` with `topicsOnly`), "Write N pending" once it has them (bulk approval: `POST /admin/catalog/tracks/approve`). Each role is one line about its topics only, and Stop appears beside anything being generated: no more AI calls are made, and the answer already asked for is still saved. **Topics:** under their role (subtopic names, no question counts; "Not approved", "No topics" and "No subtopics" marks; "Generate topics" adds the ones a role is missing), five roles a page with a find box; Approve or Hide, Add topic (a popup; a name the role already has is refused), "Generate topics", per topic "Generate subtopics" (`POST /admin/catalog/topics/{id}/subtopics/missing`), "Write N pending" and the list of subtopic names (`POST /admin/catalog/topics/approve`). **Subtopics:** everything waiting, then every other subtopic under its role and topic (`GET /admin/catalog/subtopics`), 20 a page, with one find box over role, topic and name, "Add question" (written by hand, published at once), "Generate questions" (a popup asks how many, up to 200; `?count=` of up to 20 a call), show/hide and Delete. **Questions:** the questions waiting for approval, by subtopic (`GET /admin/catalog/drafts/pending`, `POST /admin/catalog/drafts/approve`), then a search over every question that reads nothing until words are typed, ten a page, each with a delete icon (`GET /admin/catalog/questions`). Every search box on Admin needs each typed word, in any order. Writing runs in the background and can be stopped (`DELETE /admin/catalog/writing/{trackId}`), followed by polling `GET /admin/catalog/writing`. The Add questions tab also starts empty; for the picked topic, or all the role's topics, it first adds missing subtopics (`POST /admin/catalog/topics/{id}/subtopics/missing`), and it imports questions from pasted JSON, the downloadable Excel template (`public/question-template.xlsx`), or any pasted notes or document that the AI reads (`POST /admin/catalog/topics/{id}/questions/extract`), always through a preview marking each new, duplicate or needing a fix (`POST /admin/catalog/questions/preview`); subtopics show question counts, not the questions | live |
| `/topics` | Topic cards (icon, description, counts, progress bar, Open button) with create, edit, archive and delete; click anywhere on a card to open the topic | live |
| `/topics/:id?subtopic=` | Topic progress; subtopic tree with % , a progress bar per row (green when all done) and the subtopic of the question on screen highlighted; one question at a time from the selected subtopic ("All questions" when none is), under the subtopic's name, with `<` `>` and numbered buttons (20 numbers at a time), opening at the first one not yet answered; ticking or unticking it, or answering it right, moves to the next; a written answer shows under "Short answer" with "Explain more"; status, difficulty and tag filters; "Question & answer" or MCQ; read aloud, AI answer, delete (admin); "Add question" writes one of your own; a YouTube icon beside the topic, the subtopic and the question opens a video search in a new tab (topic name; topic and subtopic name; question text) | live |
| `/items/:id` | Reading view: status (Not started / Learning / Done), confidence stars, bookmark, question, answer, notes, tags, previous/next in the subtopic, edit and delete. Opening it saves the resume point | live |
| `/items/new?subtopicId=`, `/items/:id/edit` | Quill editors for question, answer and notes (images by button, paste or drop); title, type, difficulty, subtopic and tags. Before saving a new question (or a changed one) it lists items of the topic with the same question and offers "Save anyway" (`POST /api/v1/items/duplicate-check`) | live |
| `/subtopics/:id/study?item=` | One question at a time for a subtopic and everything under it: show the answer, explanation and notes; mark Done or Still learning; bookmark; Previous and Next; starts where you left off in the topic. Keys: Space or Enter shows the answer, ← → move, D done, L learning, B bookmark. "Discuss this question" and "Discuss this subtopic" open an AI chat (kept, plain text, 30 messages a day; a reply about a question can be saved to its notes) | live |
| `/saved` | Bookmarked questions and questions with notes, 20 per page; a title opens it on the study page (`GET /api/v1/items/saved`) | live |
| `/practice?topic=` | Set up a practice test (topic, subtopics, difficulty, 5 to 50 questions, time limit) and see the latest 20 with their score (`/api/v1/practice`) | live |
| `/practice/:id` | The test: answer, show the stored answer, mark "I got it", "Partly" or "I did not"; finishes when the time is up; then the score and every question | live |
| `/notes` | Every item with notes, by topic (`/api/v1/items/notes`); Export downloads one HTML file | live |
| `/study/:topicId` | Flashcards: cards due today, then new ones; the card shows its topic and subtopic, can be read aloud (question and answer) and taken to the AI (saved explanation and a chat); show the answer, then "Got it" records a successful review and moves on, while Previous and Next record nothing (`GET /api/v1/reviews/due`, `POST /api/v1/reviews`). Keys: Space or Enter shows the answer, ← → change card | live |
| `/import`, `/import?job=` | Import: an admin reads questions from one .docx or .pdf file at a time (progress, question numbers removed, each question worded clearly by AI with the document's wording beside it, repeats pointed out). Save puts the clear wording under a chosen role, to await approval. Recent imports into a topic are listed; opening one (polled while running) shows its saved questions with answers, a "completed" checkbox (`DONE` in `question_progress`), Open and Edit | live |
| `/settings` | AI provider: the fallback order every AI feature follows, then provider (Gemini, Groq, Anthropic, OpenAI, Ollama), model, base URL, on/off, whether the server has the API key, Test connection, Save. "AI providers" switches each provider on or off (`PUT /settings/llm/providers`, on Approve; Anthropic starts off); an admin sees under each one that is on what it was asked today and its daily limit (`GET /settings/llm/usage`: Groq tells it with every answer, Google only once it is reached), with a link to Google AI Studio. Appearance: Dark (default), Light or same as the system, and a theme (Midnight by default; Classic, Mocha, Nord) | live |
| `/search?q=&topic=` | Full-text search across all items (or one topic): every word must match as a prefix; results show topic › subtopic, a snippet with the matching words highlighted, type, difficulty and status; 20 at a time (`GET /api/v1/items/search`) | live |

Unknown paths redirect to `/dashboard`. There is no login; the API acts as user 1.

## On every page

- **Ctrl or ⌘ K** (or "Search…" in the sidebar; there is no Search menu item): search your topics, subtopics (`/api/v1/subtopics/search`, spaces and
  hyphens ignored) and questions (`/api/v1/items/search`), and open one. Themes are under Settings → Appearance.
- **Notifications** in the sidebar, for everyone: topics with flashcards due; for an admin also "Roles and topics", the roles being written, in a window that Minimise puts back there.
- **Study timer** in the sidebar on wide screens: 25 minutes of focus, then a 5 minute break.
- **Install:** `public/manifest.webmanifest` lets the browser install StudyTrack as an app. Offline, the built app shows what was already read (`ngsw-config.json`); nothing can be saved.
- Settings → Appearance also has text size and reading width. The subtopic study page has a focus mode (F); Practice shows a score trend; the dashboard shows 12 weeks of reviews (`/api/v1/stats/activity`).

Only an admin sees edit and delete controls for topics, subtopics and questions (`core/services/admin-access.service.ts`); a note stays
its owner's. Topics, subtopics and questions the AI writes stay hidden from learners until an admin approves them on their tab.
A running AI write shows `write-progress`; how it ended is a short message.

On a catalog topic card, "Subtopics" opens that topic's subtopics below the cards, one topic at a time. An admin can also Add subtopic there, and Edit (name only) or Delete the topic (`/api/v1/admin/catalog/topics/{id}`); copies people already have are kept. The Topics page has no edit or delete.

A user's topics come from the Catalog: `+` adds, `−` removes (progress kept; the Topics page lists removed ones with Add back). Only an admin
sees Add topic beside the role dropdown; such a topic needs no approval (`POST /admin/catalog/tracks/{id}/topics`). There is no
New topic button on the Topics page.

The main menu (`shell`) and the topic page's subtopics menu can be minimised; the choice is kept in the browser
(`core/services/layout-preferences.service.ts`). The topic page is for studying: its subtopic tree has no add, edit or delete;
"Add question" at the top opens `/items/new` in the subtopic on screen. Edit buttons use
`btn-edit`, delete buttons `btn-danger` (icon buttons `delete-btn`).

The Subtopics and Add questions tabs both start with everything waiting for approval (`pending-subtopics`), whatever is picked, with
Approve, Delete and Approve all.

A topic's page is filters and questions. Each question can be read aloud. Opening a multiple choice question and picking an option, or marking
a written answer Correct or Wrong, is kept (`POST /api/v1/items/{id}/answers`). Coming back opens the page with the first question not yet
answered, marked "Continue here".

Questions come easy first, then medium and hard. A switch by the filters shows written "Question & answer" (the default) or MCQ; the
selected subtopic is highlighted in the tree and named in the breadcrumb.

Written questions, and multiple choice ones once answered, have an AI button (with a listen button on what it shows): it shows the saved in-depth explanation (with a comparison table where it helps) or has the AI
write it. There is no "mark complete": a subtopic or topic is complete when all its questions are ticked or answered right.

Topics are grouped in a box for each role they were added from. In the catalog + is green and − red, and Add all / Remove all does every
topic of the chosen role. An added topic's card opens it.

While the AI writes an explanation, Stop ends the wait; the server may still finish and save it.
