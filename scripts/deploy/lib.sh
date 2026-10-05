# Shared helpers for deploy.sh / rollback.sh. Sourced, not run.

DEPLOY_ENV="$ROOT/scripts/deploy/deploy.env"
if [[ ! -f "$DEPLOY_ENV" ]]; then
  echo "ERROR: $DEPLOY_ENV not found. Copy deploy.env.example to deploy.env and fill it in." >&2
  exit 1
fi
# Strip CRLF in case the file was saved by a Windows editor.
source <(sed 's/\r$//' "$DEPLOY_ENV")

: "${VPS_HOST:?VPS_HOST is not set in deploy.env}"
VPS_USER="${VPS_USER:-deploy}"
VPS_PORT="${VPS_PORT:-22}"
: "${APP_DIR:?APP_DIR is not set in deploy.env}"
APP_DIR="${APP_DIR%/}"
# Same rule as ecosystem.config.cjs: the PM2 name is the app folder name.
APP_NAME="$(basename "$APP_DIR")"
KEEP_RELEASES="${KEEP_RELEASES:-5}"

SSH_OPTS=(-p "$VPS_PORT")
SCP_OPTS=(-P "$VPS_PORT")
if [[ -n "${SSH_KEY:-}" ]]; then
  SSH_OPTS+=(-i "$SSH_KEY")
  SCP_OPTS+=(-i "$SSH_KEY")
fi

log() { printf '\033[1;34m==>\033[0m %s\n' "$*"; }

# Run a command on the VPS. Node from NodeSource and `npm i -g pm2` both land
# in /usr/bin, so they are on PATH even in a non-login ssh shell.
remote() { ssh "${SSH_OPTS[@]}" "$VPS_USER@$VPS_HOST" "$@"; }
