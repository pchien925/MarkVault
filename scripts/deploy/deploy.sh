#!/usr/bin/env bash
# Build locally, upload, and restart the app's systemd service on the VPS.
#   ./scripts/deploy/deploy.sh                 build + deploy
#   ./scripts/deploy/deploy.sh --check         run checks before building
#   ./scripts/deploy/deploy.sh --skip-build    deploy the existing deploy-pkg.tar.gz
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT"
source "$ROOT/scripts/deploy/lib.sh"

SKIP_BUILD=0
BUILD_ARGS=()
for arg in "$@"; do
  case "$arg" in
    --skip-build) SKIP_BUILD=1 ;;
    --check) BUILD_ARGS+=(--check) ;;
    *) echo "Unknown option: $arg" >&2; exit 1 ;;
  esac
done

if [[ $SKIP_BUILD -eq 0 ]]; then
  bash scripts/deploy/build.sh "${BUILD_ARGS[@]}"
fi
[[ -f deploy-pkg.tar.gz ]] || { echo "ERROR: deploy-pkg.tar.gz not found, run build.sh first" >&2; exit 1; }

RELEASE="$(date +%Y%m%d%H%M%S)"

log "Uploading to $VPS_USER@$VPS_HOST"
# Into the app folder, not /tmp: only the deploy user can write there, so no
# other account on the VPS can plant or swap the package before it is unpacked.
scp "${SCP_OPTS[@]}" deploy-pkg.tar.gz "$VPS_USER@$VPS_HOST:$APP_DIR/.incoming-$RELEASE.tar.gz"

log "Activating release $RELEASE"
remote bash -s -- "$APP_DIR" "$APP_NAME" "$RELEASE" "$KEEP_RELEASES" <<'REMOTE'
set -euo pipefail
APP_DIR="$1"; APP_NAME="$2"; RELEASE="$3"; KEEP="$4"
TARBALL="$APP_DIR/.incoming-$RELEASE.tar.gz"
# Removed on every exit, failed deploys included.
trap 'rm -f "$TARBALL"' EXIT

[[ -f "$APP_DIR/shared/.env" ]] || { echo "ERROR: $APP_DIR/shared/.env missing (see docs/deploy.md)" >&2; exit 1; }
# Each app on the VPS has its own port, set in its shared/.env.
PORT="$(grep -E '^PORT=' "$APP_DIR/shared/.env" | tail -n 1 | cut -d= -f2 | tr -d '\r"'"'"' ')"
[[ -n "$PORT" ]] || { echo "ERROR: add PORT=<free port> to $APP_DIR/shared/.env" >&2; exit 1; }
# Checked before `current` moves, so a missing unit leaves the running release alone.
systemctl cat "$APP_NAME" >/dev/null 2>&1 || { echo "ERROR: /etc/systemd/system/$APP_NAME.service missing (see docs/deploy.md)" >&2; exit 1; }
mkdir -p "$APP_DIR/releases/$RELEASE" "$APP_DIR/shared/data"
# Sessions and password hashes live here: owner only.
chmod 700 "$APP_DIR/shared" "$APP_DIR/shared/data"
tar -xzf "$TARBALL" -C "$APP_DIR/releases/$RELEASE"

ln -sfn "$APP_DIR/releases/$RELEASE" "$APP_DIR/current"

# The unit (/etc/systemd/system/<app>.service) runs from the `current` symlink,
# so a restart starts the new release. -n: fail at once instead of waiting for a
# password when /etc/sudoers.d/app-<app> is missing (docs/deploy.md).
sudo -n systemctl restart "$APP_NAME"

echo "Waiting for $APP_NAME on 127.0.0.1:$PORT ..."
for i in $(seq 1 20); do
  if curl -fsS -o /dev/null "http://127.0.0.1:$PORT/"; then
    echo "App is up."
    break
  fi
  if [[ $i -eq 20 ]]; then
    echo "ERROR: app did not respond. Last logs:" >&2
    journalctl -u "$APP_NAME" -n 40 --no-pager >&2 || true
    exit 1
  fi
  sleep 1
done

# Keep only the newest $KEEP releases.
cd "$APP_DIR/releases"
ls -1 | sort | head -n -"$KEEP" | xargs -r rm -rf
REMOTE

if [[ -n "${HEALTH_URL:-}" ]]; then
  log "Checking $HEALTH_URL"
  code="$(curl -s -o /dev/null -w '%{http_code}' "$HEALTH_URL" || true)"
  echo "HTTP $code"
fi

log "Deployed release $RELEASE"
