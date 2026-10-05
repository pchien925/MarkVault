#!/usr/bin/env bash
# Point `current` back to the previous release and restart PM2.
#   ./scripts/deploy/rollback.sh
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
source "$ROOT/scripts/deploy/lib.sh"

log "Rolling back on $VPS_USER@$VPS_HOST"
remote bash -s -- "$APP_DIR" "$APP_NAME" <<'REMOTE'
set -euo pipefail
APP_DIR="$1"; APP_NAME="$2"

current="$(basename "$(readlink -f "$APP_DIR/current")")"
previous="$(ls -1 "$APP_DIR/releases" | sort | awk -v cur="$current" '$0 < cur' | tail -n 1)"
[[ -n "$previous" ]] || { echo "ERROR: no release older than $current" >&2; exit 1; }

echo "$current -> $previous"
ln -sfn "$APP_DIR/releases/$previous" "$APP_DIR/current"
pm2 delete "$APP_NAME" >/dev/null 2>&1 || true
pm2 start "$APP_DIR/current/ecosystem.config.cjs"
pm2 save >/dev/null
REMOTE

log "Rolled back"
