# StudyTrack Angular app — guide for Claude Code

`README.md` holds the quick start and known gaps. Read `docs/INDEX.md` to find the one file that answers a
question (`docs/code-map.md` maps screens and services to files). The build plan is in
`../study-track-api/docs/BUILD_PLAN.md`. Work one phase at a time.

## Database

Local and dev (Docker, and Kubernetes namespace `dev`) use one database: `study_track` on the Mac's PostgreSQL.
Never create another one in Docker or Kubernetes (no database service, StatefulSet or volume).

## Rules

Before any code change, use the `angular-coding-standards` skill
(`.claude/skills/angular-coding-standards/SKILL.md`). It loads the project rules, which live in
`.github/` and are shared with GitHub Copilot:

Before adding or changing anything on screen, also read `.github/instructions/design-language.instructions.md` and
`angular-styling-and-typography.instructions.md`, and reuse `src/styles/`. `npm run lint:all` fails on a new font size or an
unstyled button.

- `.github/copilot-instructions.md`: product context and the list of rule files.
- `.github/instructions/project.instructions.md`: rules for this app only (backend and proxy,
  `ShellComponent`, routes and placeholders, change detection, verification, docs).
- `.github/instructions/*.instructions.md` (the rest): shared change-hygiene, Angular coding, UI and
  accessibility rules.
- `.github/skills/*/SKILL.md`: workflows for components, HTTP services and testing.

### Where to change a rule

- Rules for this app only: edit `project.instructions.md` or `copilot-instructions.md` here.
- Shared rules and skills: every file that starts with a `Managed by dev-standards` comment, plus
  `.claude/skills/angular-coding-standards`, is copied from
  https://github.com/omkarchorghe16/dev-standards (cloned at `../dev-standards`) and listed in
  `.github/dev-standards.lock`. Do not edit those copies here. Change them in `../dev-standards`, then
  run `./sync.sh --all` there and commit the result in each repository.
- `../dev-standards/sync.sh --check .` (run from this repository) reports drift.

## Commands

```bash
npm start                                   # ng serve on 4201 with proxy.conf.json (/api -> 8084)
npx ng build                                # production build; must have no errors or budget warnings
npm run typecheck                           # tsc --noEmit -p tsconfig.app.json --noUnusedLocals --noUnusedParameters
bash scripts/check-docs.sh                  # docs match the code
npm test                                    # unit tests
npm run check:contract                      # calls and models match contract/openapi.json (-- --update copies it from the API)
npm run lint:all                            # ESLint, stylelint, Prettier (npm run format fixes formatting)
npm run e2e                                 # browser + accessibility tests, backend stubbed (e2e/)
```

`npm test` runs the Vitest unit tests (`*.spec.ts`).

Docker and Kubernetes (Docker Desktop on a Mac): `Dockerfile` + `nginx/` (serves the app, forwards `/api` to `API_UPSTREAM`),
`compose.yaml` (UI only), `k8s/` and `scripts/deploy-local-k8s.sh`; the combined deploy script is in `study-track-api`
(`scripts/deploy-local-stack.sh`). See `docs/running-and-deploying.md`.

## Related repositories (siblings in ../)

- `study-track-api` (8084): the only backend. Flyway migrations; keep its H2 `test-schema.sql` in step.

## Building from the user's to-do lists

The Notes page keeps to-do lists. Only when the user asks to work on them, read them from the running app: `curl -s localhost:8088/api/v1/notes`
(Kubernetes: 8091), entries with `kind` `TODO`; a list with `done` true is completed, and `body` has one item per line. Say which open
items you found and ask about unclear ones, then build one at a time. Leave ticking a list as completed to the user, unless they ask for it.

## Filling a role with content

Topics, subtopics, explanations and questions for a role are written by Claude and saved through the API, not by the app's AI
providers: follow `../study-track-api/.claude/skills/role-content/SKILL.md`.

## Before debugging "no data" problems

Check that the API was started after the relevant change (`lsof -nP -iTCP:8084 -sTCP:LISTEN`). `ng serve`
loads `proxy.conf.json` only at startup. A `200` whose body is `<!doctype html>` means the dev server is
not proxying that path; a `502`/`504` means the proxy works but the API is not running.
