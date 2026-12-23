# StudyTrack UI

Angular 22 front end for **StudyTrack**, a study tracker: subjects, topics and Q&A items with rich content, topic
completion, flashcards, a shared catalog, AI explanations and import of Word, PDF, Markdown, text and CSV notes.
The back end is [`study-track-api`](https://github.com/omkarchorghe16/study-track-api) (port 8083).

## Quick start

| What | Command | URL |
|---|---|---|
| Develop (start the API first) | `npm install && npm start` | http://localhost:4201 |
| Production build | `npx ng build` | |
| Type check | `npm run typecheck` | |
| Docs check | `bash scripts/check-docs.sh` | |
| Start everything in one click | launchers in `study-track-api` (see [running and deploying](docs/running-and-deploying.md)) | |

## Documentation

Start at [`docs/INDEX.md`](docs/INDEX.md).

| File | What is in it |
|---|---|
| [`docs/code-map.md`](docs/code-map.md) | Each screen and service, with its files and endpoints |
| [`docs/screens.md`](docs/screens.md) | What each screen does |
| [`docs/architecture.md`](docs/architecture.md) | How the main parts work and why |
| [`docs/running-and-deploying.md`](docs/running-and-deploying.md) | Local, Docker and Kubernetes |

## Status and known gaps

Build plan phases 1 to 6 are done. Phase 7 (accounts and deployment) is not started, apart from Docker and local
Kubernetes.

- There is no login and the API acts as user 1, an admin. Do not expose the app publicly.
- No tests (`npm test` does not work), no browser smoke test and no CI workflow.
