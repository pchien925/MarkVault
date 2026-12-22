#!/usr/bin/env bash
# One-time VPS setup, run from the local machine (Git Bash) - docs/deploy.md.
#   ./scripts/deploy/setup-server.sh    run this app under systemd as user "deploy"
# Logs in as ADMIN_USER from deploy.env (the account with sudo; the sudo
# password is asked once), uploads scripts/ops/setup-app-service.sh and
# scripts/deploy/<app>.service, and runs the setup. Safe to run again, e.g.
# after editing <app>.service.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT"
source "$ROOT/scripts/deploy/lib.sh"

ADMIN_USER="${ADMIN_USER:-$VPS_USER}"
[[ "$ADMIN_USER" != "deploy" ]] || { echo "ERROR: set ADMIN_USER=<account with sudo> in scripts/deploy/deploy.env (deploy has no sudo)" >&2; exit 1; }

# Arguments are expanded locally on purpose (SC2029): only checked values go in.
# shellcheck disable=SC2029
admin() { ssh "${SSH_OPTS[@]}" "$@"; }
TARGET="$ADMIN_USER@$VPS_HOST"

[[ $# -eq 0 ]] || { echo "Unknown option: $1" >&2; exit 1; }

[[ "$APP_NAME" =~ ^[a-z0-9-]+$ ]] || { echo "ERROR: app folder name '$APP_NAME' must be lowercase letters, digits and '-'" >&2; exit 1; }
UNIT="scripts/deploy/$APP_NAME.service"
SETUP="scripts/ops/setup-app-service.sh"
[[ -f "$UNIT" ]] || { echo "ERROR: $UNIT not found (unit for APP_DIR=$APP_DIR)" >&2; exit 1; }
[[ -f "$SETUP" ]] || { echo "ERROR: $SETUP not found" >&2; exit 1; }

log "Uploading setup files to $TARGET"
REMOTE_DIR="$(admin "$TARGET" 'mktemp -d')"
[[ "$REMOTE_DIR" =~ ^/tmp/tmp\.[A-Za-z0-9]+$ ]] || { echo "ERROR: unexpected remote temp dir '$REMOTE_DIR'" >&2; exit 1; }
scp "${SCP_OPTS[@]}" "$SETUP" "$UNIT" "$TARGET:$REMOTE_DIR/"

log "Running setup for $APP_NAME (sudo password of $ADMIN_USER may be asked)"
admin -t "$TARGET" "sudo bash $REMOTE_DIR/setup-app-service.sh $APP_NAME $REMOTE_DIR/$APP_NAME.service; rc=\$?; rm -rf $REMOTE_DIR; exit \$rc"
