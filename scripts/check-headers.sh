#!/usr/bin/env bash
# Checks that a built image sends the security headers with every kind of answer. nginx drops the server's headers in any
# location that adds its own, so each kind is asked for. Usage: bash scripts/check-headers.sh [image]
set -uo pipefail
image=${1:-study-track-ui:local}
container=$(docker run -d --rm -p 127.0.0.1::80 "$image") || exit 1
trap 'docker stop -t 1 "$container" >/dev/null' EXIT
base="http://$(docker port "$container" 80/tcp | head -1)"
fail=0
problem() { printf 'headers check: %s\n' "$1" >&2; fail=1; }

for _ in $(seq 50); do curl -fs "$base/healthz" >/dev/null && break; sleep 0.2; done

script=$(curl -fs "$base/" | grep -oE 'main-[A-Za-z0-9_-]+\.js' | head -1)
[[ -n "$script" ]] || problem 'the page names no main script'
for path in / /dashboard /index.html "/$script" /theme-init.js /ngsw.json /manifest.webmanifest /icon.svg /healthz; do
  headers=$(curl -s -o /dev/null -D - "$base$path")
  for name in X-Content-Type-Options X-Frame-Options Referrer-Policy; do
    [[ $(grep -ci "^$name:" <<<"$headers") -eq 1 ]] || problem "$path does not send $name exactly once"
  done
done
for path in / /dashboard; do
  curl -s -o /dev/null -D - "$base$path" | grep -qi '^Content-Security-Policy:' || problem "$path sends no Content-Security-Policy"
done

[[ $fail -eq 0 ]] && echo 'headers check: ok'
exit $fail
