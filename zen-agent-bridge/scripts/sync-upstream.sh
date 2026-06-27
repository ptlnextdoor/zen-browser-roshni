#!/usr/bin/env bash
set -euo pipefail

UPSTREAM_REMOTE="${ZEN_UPSTREAM_REMOTE:-upstream}"
UPSTREAM_BRANCH="${ZEN_UPSTREAM_BRANCH:-main}"
PATCH_DIR="${ZEN_PATCH_DIR:-patches}"

if ! git remote get-url "$UPSTREAM_REMOTE" >/dev/null 2>&1; then
  echo "Missing remote '$UPSTREAM_REMOTE'. Add it with: git remote add $UPSTREAM_REMOTE https://github.com/zen-browser/desktop.git" >&2
  exit 2
fi

git fetch "$UPSTREAM_REMOTE" "$UPSTREAM_BRANCH" --tags
git rebase "$UPSTREAM_REMOTE/$UPSTREAM_BRANCH"

if compgen -G "$PATCH_DIR/*.patch" >/dev/null; then
  git am --3way "$PATCH_DIR"/*.patch || {
    echo "Patch overlay conflicted. Resolve, then run: git am --continue" >&2
    exit 1
  }
fi

npm ci
npm run check

echo "Zen Agent Bridge overlay is current with $UPSTREAM_REMOTE/$UPSTREAM_BRANCH"
