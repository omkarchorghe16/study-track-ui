#!/usr/bin/env bash
# Deploys the UI to the local Docker Desktop Kubernetes cluster (namespace dev).
# Usage: bash scripts/deploy-local-k8s.sh <local-image-tag>    (build the image first: docker build -t study-track-ui:<tag> .)
set -euo pipefail

if [[ $# -ne 1 || ! $1 =~ ^[A-Za-z0-9_][A-Za-z0-9_.-]{0,127}$ ]]; then
  printf 'Usage: bash scripts/deploy-local-k8s.sh <local-image-tag>\n' >&2
  exit 2
fi

for command_name in kubectl docker curl; do
  if ! command -v "$command_name" >/dev/null 2>&1; then
    printf '%s is required for local Kubernetes deployment.\n' "$command_name" >&2
    exit 1
  fi
done

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
image="study-track-ui:$1"
port_forward_pid=""
port_forward_log=""

cleanup() {
  if [[ -n "$port_forward_pid" ]]; then
    kill "$port_forward_pid" 2>/dev/null || true
    wait "$port_forward_pid" 2>/dev/null || true
  fi
  if [[ -n "$port_forward_log" ]]; then
    rm -f "$port_forward_log"
  fi
}
trap cleanup EXIT

current_context="$(kubectl config current-context)"
if [[ "$current_context" != "docker-desktop" ]]; then
  printf 'Refusing deployment: current kubectl context is %s, expected docker-desktop.\n' "$current_context" >&2
  exit 1
fi

if ! docker image inspect "$image" >/dev/null 2>&1; then
  printf 'Local image %s was not found. Build it first: docker build -t %s .\n' "$image" "$image" >&2
  exit 1
fi

kubectl create namespace dev --dry-run=client --output yaml | kubectl apply -f -
kubectl apply -f "${repo_root}/k8s/service.yaml" -f "${repo_root}/k8s/ingress.yaml"
sed "s|study-track-ui:REPLACE_WITH_LOCAL_TAG|${image}|" "${repo_root}/k8s/deployment.yaml" | kubectl apply -f -

kubectl rollout restart --namespace dev deployment/study-track-ui
kubectl rollout status --namespace dev deployment/study-track-ui

# Keep the Mac's disk in check: the image just deployed and the one before it stay (images in use are kept too).
{ docker images "${image%:*}" --format '{{.CreatedAt}}|{{.Tag}}' | sort -r | cut -d'|' -f2 \
    | grep -vxE "<none>|local|previous|${image##*:}" | tail -n +2 || true; } \
  | while read -r old_tag; do docker rmi "${image%:*}:${old_tag}" >/dev/null 2>&1 || true; done
# Build cache: drop the least recently used beyond 10 GB, so recent builds are still reused.
docker builder prune --all --force --max-used-space 10GB >/dev/null 2>&1 || true

port_forward_log="$(mktemp)"
kubectl port-forward --address 127.0.0.1 --namespace dev service/study-track-ui 18080:8091 >"$port_forward_log" 2>&1 &
port_forward_pid=$!

for attempt in {1..30}; do
  if grep -Fq 'Forwarding from 127.0.0.1:18080' "$port_forward_log"; then
    break
  fi
  if ! kill -0 "$port_forward_pid" 2>/dev/null; then
    cat "$port_forward_log" >&2
    printf 'Unable to start the Kubernetes port-forward for the smoke test.\n' >&2
    exit 1
  fi
  sleep 1
done

if ! curl --connect-timeout 2 --max-time 5 --fail --silent --output /dev/null http://127.0.0.1:18080/healthz; then
  printf 'UI smoke test failed: /healthz did not answer.\n' >&2
  exit 1
fi
printf 'UI is up.\n'

# The API may still be starting; this only reports whether the UI can reach it.
if curl --connect-timeout 2 --max-time 5 --fail --silent --output /dev/null http://127.0.0.1:18080/api/v1/status; then
  printf 'The UI reaches the API.\n'
else
  printf 'Note: the UI could not reach the API yet (deploy or start study-track-api in namespace dev).\n'
fi
