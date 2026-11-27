#!/usr/bin/env bash
# Agent Manager worktree setup (macOS / Linux). Runs once per new worktree, 5 minute limit.
# Env: WORKTREE_PATH = the new worktree, REPO_PATH = the main repository root.
# Agent Manager already copies root-level .env files. This copies the nested ones.
set -euo pipefail

: "${WORKTREE_PATH:?WORKTREE_PATH must be set (Agent Manager sets it)}"
: "${REPO_PATH:?REPO_PATH must be set (Agent Manager sets it)}"

# Nested env files hold secrets and are not tracked by git. Never overwrite.
for rel in apps/api/.env apps/web/.env.local; do
  src="$REPO_PATH/$rel"
  dst="$WORKTREE_PATH/$rel"
  if [ -f "$src" ] && [ ! -e "$dst" ]; then
    mkdir -p "$(dirname "$dst")"
    cp "$src" "$dst"
    echo "copied $rel"
  fi
done

cd "$WORKTREE_PATH"

npm ci

if [ -f apps/api/pyproject.toml ]; then
  (cd apps/api && uv sync)
fi

echo "worktree ready: $WORKTREE_PATH"
