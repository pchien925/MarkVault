# shellcheck shell=bash
# Shared helpers for deploy.sh / rollback.sh. Sourced, not run.

DEPLOY_ENV="$ROOT/scripts/deploy/deploy.env"
if [[ ! -f "$DEPLOY_ENV" ]]; then
  echo "ERROR: $DEPLOY_ENV not found. Copy deploy.env.example to deploy.env and fill it in." >&2
  exit 1
fi
# Strip CRLF in case the file was saved by a Windows editor.
# shellcheck source=/dev/null # deploy.env is local config, not in the repo.
source <(sed 's/\r$//' "$DEPLOY_ENV")

: "${VPS_HOST:?VPS_HOST is not set in deploy.env}"
VPS_USER="${VPS_USER:-deploy}"
VPS_PORT="${VPS_PORT:-22}"
: "${APP_DIR:?APP_DIR is not set in deploy.env}"
APP_DIR="${APP_DIR%/}"
# The systemd service name is the app folder name (/var/www/<app> -> <app>.service).
# shellcheck disable=SC2034 # used by the scripts that source this file.
APP_NAME="$(basename "$APP_DIR")"
KEEP_RELEASES="${KEEP_RELEASES:-5}"

SSH_OPTS=(-p "$VPS_PORT")
SCP_OPTS=(-P "$VPS_PORT")
if [[ -n "${SSH_KEY:-}" ]]; then
  SSH_OPTS+=(-i "$SSH_KEY")
  SCP_OPTS+=(-i "$SSH_KEY")
fi

log() { printf '\033[1;34m==>\033[0m %s\n' "$*"; }

# Run a command on the VPS (non-login ssh shell: only system paths such as
# /usr/bin are on PATH). Arguments are
# expanded locally on purpose (SC2029): callers pass values, not remote variables.
# shellcheck disable=SC2029
remote() { ssh "${SSH_OPTS[@]}" "$VPS_USER@$VPS_HOST" "$@"; }
