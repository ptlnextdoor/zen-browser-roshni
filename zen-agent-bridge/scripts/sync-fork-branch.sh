#!/usr/bin/env bash
set -euo pipefail

UPSTREAM_REMOTE="${ZEN_UPSTREAM_REMOTE:-upstream}"
UPSTREAM_BRANCH="${ZEN_UPSTREAM_BRANCH:-dev}"
OVERLAY_BRANCH="${ZEN_OVERLAY_BRANCH:-roshni/bridge}"

if ! git remote get-url "$UPSTREAM_REMOTE" >/dev/null 2>&1; then
  git remote add "$UPSTREAM_REMOTE" https://github.com/zen-browser/desktop.git
fi

git fetch "$UPSTREAM_REMOTE" "$UPSTREAM_BRANCH" --tags
git switch "$OVERLAY_BRANCH"
git rebase "$UPSTREAM_REMOTE/$UPSTREAM_BRANCH"

if [ -d zen-agent-bridge ]; then
  (cd zen-agent-bridge && npm ci && npm run check)
fi

echo "${OVERLAY_BRANCH} is now rebased on ${UPSTREAM_REMOTE}/${UPSTREAM_BRANCH}"
