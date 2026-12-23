# Running and deploying

## Run it

Start PostgreSQL first. From the `study-track-api` folder:

| Where | Start | App | API docs | API health |
|---|---|---|---|---|
| On your Mac | `bash scripts/start-local.sh local` | http://localhost:4201 | http://localhost:8083/swagger-ui.html | http://localhost:8083/actuator/health |
| Docker | `bash scripts/start-local.sh docker` | http://localhost:8088 | http://localhost:8088/swagger-ui.html | http://localhost:8093/actuator/health |
| Kubernetes (`dev`) | `bash scripts/start-local.sh k8s` | http://localhost:8091 | http://localhost:8091/swagger-ui.html | `kubectl get pods -n dev` |

Stop all three with `bash scripts/start-local.sh stop`; see what runs with `bash scripts/start-local.sh status`.

**There is no login.** Open the app and start using it; you act as user 1, who is an admin.

Pages (add to any app address): `/dashboard`, `/catalog`, `/topics`, `/import`, `/search`, `/settings`, `/admin`, `/practice`, `/saved`.

All three use the `study_track` database on your Mac. Add `--own-db` to `docker` or `k8s` for a separate, empty
database inside Docker or the cluster (it gets the shared catalog, not your topics).

To develop the UI alone, start the API and run `npm install && npm start` here.

## This repository's container files

- `Dockerfile` and `nginx/`: builds the app and serves it with nginx, which forwards `/api` and the API docs to
  `API_UPSTREAM`, so the app keeps relative paths and needs no CORS.
- `compose.yaml`: only the UI in Docker on http://localhost:8088, with the API on your Mac (set
  `FRONTEND_ORIGIN=http://localhost:8088` for the API). Do not run it next to the full Docker setup.
- `k8s/` and `scripts/deploy-local-k8s.sh <tag>`: only the UI in Kubernetes.

The full details (what each mode does, images, troubleshooting) are in `study-track-api`,
`docs/running-and-deploying.md`.
