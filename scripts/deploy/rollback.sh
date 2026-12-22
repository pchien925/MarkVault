#!/usr/bin/env bash
# Point `current` back to the previous release and restart the systemd service.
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
systemctl cat "$APP_NAME" >/dev/null 2>&1 || { echo "ERROR: /etc/systemd/system/$APP_NAME.service missing (see docs/deploy.md)" >&2; exit 1; }

echo "$current -> $previous"
ln -sfn "$APP_DIR/releases/$previous" "$APP_DIR/current"
sudo -n systemctl restart "$APP_NAME"
REMOTE

log "Rolled back"
