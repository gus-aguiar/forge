#!/usr/bin/env bash
# Build the forge-play image from the already-built artifacts and ship it to the VPS.
# The VPS side is a forced-command, sudo-restricted user ("forgedeploy") that can only run
# /usr/local/bin/forge-play-deploy <tag>: docker load, swap compose tag, wait healthy, auto-rollback.
# Env: SSH_KEY (private key), VPS_HOST, VPS_KNOWN_HOSTS; optional DEPLOY_USER (default forgedeploy), TAG.
set -euo pipefail
cd "$(dirname "$0")/.."
TAG="${TAG:-$(git rev-parse --short=8 HEAD)}"
USER_="${DEPLOY_USER:-forgedeploy}"
: "${SSH_KEY:?}" "${VPS_HOST:?}" "${VPS_KNOWN_HOSTS:?}"

test -f forge-web/target/forge-web.jar || { echo "missing forge-web/target/forge-web.jar (build first)"; exit 1; }
test -f forge-web-client/dist/index.html || { echo "missing forge-web-client/dist (build first)"; exit 1; }

CTX=$(mktemp -d)
trap 'rm -rf "$CTX" "$HOME/.ssh/forge_deploy"' EXIT
cp forge-web/target/forge-web.jar "$CTX/"
cp -r forge-web-client/dist "$CTX/public"
cp -r forge-gui/res "$CTX/res"
docker build -q -f deploy/Dockerfile.web -t "forge-play:$TAG" "$CTX"

mkdir -p ~/.ssh && chmod 700 ~/.ssh
printf '%s\n' "$SSH_KEY" > ~/.ssh/forge_deploy && chmod 600 ~/.ssh/forge_deploy
printf '%s\n' "$VPS_KNOWN_HOSTS" > ~/.ssh/known_hosts
docker save "forge-play:$TAG" | gzip -1 | ssh -i ~/.ssh/forge_deploy -o BatchMode=yes -o StrictHostKeyChecking=yes "$USER_@$VPS_HOST" "$TAG"

# Public check through the edge proxy.
for i in $(seq 1 20); do
  curl -fsS "https://play.72-60-148-65.sslip.io/api/health" && { echo; echo "deployed forge-play:$TAG"; exit 0; }
  sleep 3
done
echo "public health check failed"; exit 1
