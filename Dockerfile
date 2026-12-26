# StudyTrack UI: builds the Angular app, then serves it with nginx, which also forwards /api to the API.
# docker build -t study-track-ui:local .
FROM node:26-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npx ng build

FROM nginx:1.31-alpine
# Security fixes published after the base image was built.
RUN apk upgrade --no-cache
# The official image fills /etc/nginx/templates/*.template from the environment when the container starts.
COPY nginx/default.conf.template /etc/nginx/templates/default.conf.template
COPY nginx/security-headers.conf /etc/nginx/security-headers.conf
COPY --chmod=755 nginx/12-resolver.envsh /docker-entrypoint.d/12-resolver.envsh
COPY --from=build /app/dist/study-track-ui/browser /usr/share/nginx/html
# Where /api is forwarded: a Compose service, a Kubernetes service, or the Mac host (host.docker.internal).
ENV API_UPSTREAM=http://study-track-api:8084
EXPOSE 80
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s CMD wget -qO- http://127.0.0.1/healthz >/dev/null || exit 1
