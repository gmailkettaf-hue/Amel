#!/usr/bin/env bash
set -euo pipefail

REMOTE="${1:-origin}"
PROPOSED_NEW_BRANCHES="${2:-0}"
MAX_BRANCHES="${AMAL_MAX_NON_MAIN_BRANCHES:-2}"

if ! [[ "$PROPOSED_NEW_BRANCHES" =~ ^[0-9]+$ ]]; then
  echo "Invalid proposed branch count: $PROPOSED_NEW_BRANCHES" >&2
  exit 2
fi
if ! [[ "$MAX_BRANCHES" =~ ^[0-9]+$ ]]; then
  echo "Invalid AMAL_MAX_NON_MAIN_BRANCHES: $MAX_BRANCHES" >&2
  exit 2
fi

REMOTE_BRANCHES="$(git ls-remote --heads "$REMOTE")"
CURRENT_COUNT="$(
  printf '%s\n' "$REMOTE_BRANCHES" |
    awk '$2 ~ /^refs\/heads\// && $2 != "refs/heads/main" { count++ }
         END { print count + 0 }'
)"
TOTAL=$((CURRENT_COUNT + PROPOSED_NEW_BRANCHES))

echo "Amal branch policy: current=$CURRENT_COUNT proposed_new=$PROPOSED_NEW_BRANCHES limit=$MAX_BRANCHES"
if (( TOTAL > MAX_BRANCHES )); then
  echo "::error::Branch creation blocked: Amal allows at most $MAX_BRANCHES non-main branches."
  echo "Merge or otherwise resolve an existing branch before creating another."
  exit 1
fi
