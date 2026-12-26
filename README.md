# StudyTrack UI

Angular 22 front end for **StudyTrack**, a study tracker: topics, subtopics and Q&A items with rich content, subtopic
completion, flashcards, a shared catalog, AI explanations and import of Word, PDF, Markdown, text and CSV notes.
The back end is [`study-track-api`](https://github.com/omkarchorghe16/study-track-api) (port 8084).

## Run it

**Want http://localhost:4201?** From the `study-track-api` folder run:

```bash
bash scripts/start-local.sh local
```

It starts PostgreSQL if needed, then the API and the app, and opens the browser. Only this mode uses port 4201:
starting Docker, Kubernetes or pgAdmin does not. Docker serves the app on 8088 and Kubernetes on 8091. The app has no
login page yet.

All the ways to run it, from the `study-track-api` folder:

| Where | Start | App | API docs | API health |
|---|---|---|---|---|
| On your Mac | `bash scripts/start-local.sh local` | http://localhost:4201 | http://localhost:8084/swagger-ui.html | http://localhost:8084/actuator/health |
| Docker | `bash scripts/start-local.sh docker` | http://localhost:8088 | http://localhost:8088/swagger-ui.html | http://localhost:8093/actuator/health |
| Kubernetes (`dev`) | `bash scripts/start-local.sh k8s` | http://localhost:8091 | http://localhost:8091/swagger-ui.html | `kubectl get pods -n dev` |

Stop all three with `bash scripts/start-local.sh stop`; see what runs with `bash scripts/start-local.sh status`.

**There is no login.** Open the app and start using it; you act as user 1, who is an admin.

Pages (add to any app address): `/dashboard`, `/catalog`, `/topics`, `/import`, `/search`, `/settings`, `/admin`, `/practice`, `/saved`.

All three use the `study_track` database on your Mac, the only database there is.

| Also (in this folder) | Command |
|---|---|
| Unit tests | `npm test` (with the coverage minimum: `npm run test:coverage`) |
| Lint and format | `npm run lint:all` (fix formatting: `npm run format`) |
| Browser and accessibility tests | `npm run e2e` (first time: `npx playwright install chromium`) |
| Production build | `npx ng build` |
| Type check | `npm run typecheck` |
| Calls and models match the API | `npm run check:contract` (after an API change: `npm run check:contract -- --update`) |
| Docs check | `bash scripts/check-docs.sh` |

## Documentation

Start at [`docs/INDEX.md`](docs/INDEX.md).

| File | What is in it |
|---|---|
| [`docs/code-map.md`](docs/code-map.md) | Each screen and service, with its files and endpoints |
| [`docs/screens.md`](docs/screens.md) | What each screen does |
| [`docs/architecture.md`](docs/architecture.md) | Diagrams, technologies, main flows and decisions |
| [`docs/running-and-deploying.md`](docs/running-and-deploying.md) | Local, Docker and Kubernetes |

## Status and known gaps

CI (`.github/workflows/ci.yml`) runs the docs check, lint, build, type check, API contract check, unit tests with
coverage, browser and accessibility tests, a security header check, and a dependency and image scan. Build plan phases 1 to 6 are done. Phase 7 (accounts and deployment) is not started, apart from Docker and local
Kubernetes.

- There is no login and the API acts as user 1, an admin. Do not expose the app publicly.
- Unit tests cover only part of the app; browser tests (`npm run e2e`) run against a stubbed backend.
