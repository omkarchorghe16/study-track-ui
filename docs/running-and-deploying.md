# Running and deploying

## Run locally

```bash
npm install
npm start                 # http://localhost:4201, proxies /api to http://localhost:8083
```

Start `study-track-api` first (see that repository's `docs/running-and-deploying.md`). If it is not running, pages say
"… The StudyTrack API (port 8083) is not reachable." with a Retry button.

## Docker and Kubernetes (Mac)

**To start everything with one click** (PostgreSQL, API and this UI, in Docker Desktop's Kubernetes or in Docker), use the launchers in the
`study-track-api` repository: double-click `Start-StudyTrack-Kubernetes.command` or `Start-StudyTrack-Docker.command` in Finder, or press Run
on the `StudyTrack: start ...` configurations in IntelliJ (see its `docs/running-and-deploying.md`, "One-click start"). The details below are for doing it by hand.

The UI image (`Dockerfile`) builds the Angular app and serves it with nginx, which also forwards `/api` and the API docs
(`/swagger-ui`, `/v3/api-docs`) to the API. So the app keeps calling relative `/api` paths, people open **one address**, and
there is no CORS to set up. nginx finds the API when a request arrives, so the UI container starts even before the API is ready.
`API_UPSTREAM` says where the API is (default `http://study-track-api:8083`; in Kubernetes `http://study-track-api`).

| What | How |
|---|---|
| Everything in Docker (PostgreSQL, API, UI) | in `study-track-api`: `docker compose -f compose.stack.yaml up --build -d`, then http://localhost:8080 |
| Only the UI in Docker, API on your Mac | `docker compose up --build -d` here, then http://localhost:8080. Set `FRONTEND_ORIGIN=http://localhost:8080` in the API's `.env` |
| UI and API in local Kubernetes (Docker Desktop, namespace `dev`) | in `study-track-api`: `bash scripts/deploy-local-stack.sh dev-1` (builds both images, deploys PostgreSQL, the API and this UI) |
| Only this UI in local Kubernetes | `docker build -t study-track-ui:dev-1 .` then `bash scripts/deploy-local-k8s.sh dev-1` |

In Kubernetes the app is at http://study-track.localhost (needs the ingress-nginx controller; see the API repository's `docs/running-and-deploying.md`),
or `kubectl port-forward --namespace dev service/study-track-ui 8080:80` and http://localhost:8080. The manifests are in `k8s/`
(Deployment, Service, Ingress). `npm start` (port 4201, `proxy.conf.json` to the API on 8083) stays the way to develop.
