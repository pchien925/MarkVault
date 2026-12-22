#!/usr/bin/env bash
# One-time VPS setup that runs one app under systemd as user "deploy"
# (docs/deploy.md). Run once per app, with sudo, from the admin account:
#   sudo bash setup-app-service.sh <app> <unit file>
#   sudo bash setup-app-service.sh latex-studio ./latex-studio.service
#   sudo bash setup-app-service.sh markvault ./markvault.service
# Idempotent: safe to run again (e.g. after editing the unit file).
#
# For <app> it sets up:
#   - user "deploy": no password, SSH key copied from the sudo user, group
#     systemd-journal (reads logs), NOT in the sudo group
#   - /etc/systemd/system/<app>.service from <unit file>, enabled at boot
#   - /etc/sudoers.d/app-<app>: deploy may restart/stop/start <app>, nothing else
#   - /var/www and /var/www/<app> owned by deploy
#   - host-wide: journald size cap, swap sysctl (SWAPPINESS, default 30 for 1 GB RAM)
# then (re)starts <app> and checks it answers on its PORT.
#
# Another process still listening on the app's PORT makes the script stop:
# two processes would overwrite the data.
# Usually run from the local machine: ./scripts/deploy/setup-server.sh
set -euo pipefail

DEPLOY_USER=deploy
SWAPPINESS="${SWAPPINESS:-30}"

die() { echo "ERROR: $*" >&2; exit 1; }
log() { printf '\033[1;34m==>\033[0m %s\n' "$*"; }

[[ $EUID -eq 0 ]] || die "run with sudo"
[[ $# -eq 2 ]] || die "usage: sudo bash $0 <app> <unit file>"
APP="$1"
UNIT_SRC="$2"
[[ "$APP" =~ ^[a-z0-9-]+$ ]] || die "app name: lowercase letters, digits and '-' only (it names the unit and the sudoers file)"
APP_DIR="/var/www/$APP"
UNIT="/etc/systemd/system/$APP.service"
SUDOERS="/etc/sudoers.d/app-$APP"

[[ -f "$UNIT_SRC" ]] || die "$UNIT_SRC not found"
grep -qx "User=$DEPLOY_USER" "$UNIT_SRC" || die "$UNIT_SRC must contain User=$DEPLOY_USER"
grep -qx "WorkingDirectory=$APP_DIR/current" "$UNIT_SRC" || die "$UNIT_SRC must contain WorkingDirectory=$APP_DIR/current"
[[ -f "$APP_DIR/shared/.env" ]] || die "$APP_DIR/shared/.env missing (docs/deploy.md)"
PORT="$(grep -E '^PORT=' "$APP_DIR/shared/.env" | tail -n 1 | cut -d= -f2 | tr -d '\r"'"'"' ')"
[[ "$PORT" =~ ^[0-9]+$ ]] || die "add PORT=<port> to $APP_DIR/shared/.env"
ADMIN_USER="${SUDO_USER:-root}"

log "User $DEPLOY_USER"
if ! id "$DEPLOY_USER" >/dev/null 2>&1; then
  adduser --disabled-password --gecos "" "$DEPLOY_USER"
fi
usermod -aG systemd-journal "$DEPLOY_USER"
DEPLOY_HOME="$(getent passwd "$DEPLOY_USER" | cut -d: -f6)"
ADMIN_HOME="$(getent passwd "$ADMIN_USER" | cut -d: -f6)"
if [[ ! -s "$DEPLOY_HOME/.ssh/authorized_keys" ]]; then
  [[ -s "$ADMIN_HOME/.ssh/authorized_keys" ]] || die "no $ADMIN_HOME/.ssh/authorized_keys to copy: add a key to $DEPLOY_HOME/.ssh/authorized_keys by hand"
  install -d -m 700 -o "$DEPLOY_USER" -g "$DEPLOY_USER" "$DEPLOY_HOME/.ssh"
  install -m 600 -o "$DEPLOY_USER" -g "$DEPLOY_USER" "$ADMIN_HOME/.ssh/authorized_keys" "$DEPLOY_HOME/.ssh/authorized_keys"
  echo "Copied SSH keys of $ADMIN_USER to $DEPLOY_USER."
fi
ALLOW_USERS="$(sshd -T 2>/dev/null | awk '$1 == "allowusers" { $1 = ""; print }')"
if [[ -n "$ALLOW_USERS" && " $ALLOW_USERS " != *" $DEPLOY_USER "* ]]; then
  echo "WARNING: sshd AllowUsers does not list $DEPLOY_USER: add it in /etc/ssh/sshd_config, then 'systemctl restart ssh'." >&2
fi

log "Unit $UNIT"
install -m 644 -o root -g root "$UNIT_SRC" "$UNIT"
systemd-analyze verify "$UNIT"
systemctl daemon-reload
systemctl enable "$APP" >/dev/null

log "Sudoers $SUDOERS"
tmp="$(mktemp)"
trap 'rm -f "$tmp"' EXIT
printf '%s ALL=(root) NOPASSWD: /usr/bin/systemctl restart %s, /usr/bin/systemctl stop %s, /usr/bin/systemctl start %s\n' \
  "$DEPLOY_USER" "$APP" "$APP" "$APP" > "$tmp"
visudo -cf "$tmp" >/dev/null || die "generated sudoers line is invalid"
install -m 440 -o root -g root "$tmp" "$SUDOERS"

log "Journald size cap, swap sysctl (host-wide)"
mkdir -p /etc/systemd/journald.conf.d
JOURNALD_CONF="$(printf '[Journal]\nSystemMaxUse=500M\nMaxRetentionSec=14day\n')"
if [[ "$(cat /etc/systemd/journald.conf.d/size.conf 2>/dev/null || true)" != "$JOURNALD_CONF" ]]; then
  printf '%s\n' "$JOURNALD_CONF" > /etc/systemd/journald.conf.d/size.conf
  systemctl restart systemd-journald
fi
printf 'vm.swappiness=%s\nvm.vfs_cache_pressure=50\n' "$SWAPPINESS" > /etc/sysctl.d/99-swap.conf
sysctl -q -p /etc/sysctl.d/99-swap.conf

# Everything above changes nothing for the running app. From here on it is down.
# Two processes of the same app would overwrite each other's data.
if ss -Hltn "sport = :$PORT" | grep -q . && ! systemctl is-active --quiet "$APP"; then
  die "port $PORT is still in use by another process ('ss -ltnp | grep :$PORT'). Nothing was moved; stop it and run again."
fi

log "Ownership of /var/www/$APP -> $DEPLOY_USER"
chown "$DEPLOY_USER:$DEPLOY_USER" /var/www
[[ -f /var/www/PORTS.md ]] && chown "$DEPLOY_USER:$DEPLOY_USER" /var/www/PORTS.md
chown -R "$DEPLOY_USER:$DEPLOY_USER" "$APP_DIR"
chmod 600 "$APP_DIR/shared/.env"

if [[ ! -e "$APP_DIR/current" ]]; then
  log "Done. No release yet: the first ./scripts/deploy/deploy.sh starts $APP."
  exit 0
fi

log "Starting $APP on 127.0.0.1:$PORT"
systemctl restart "$APP"
for i in $(seq 1 30); do
  if curl -fsS -o /dev/null "http://127.0.0.1:$PORT/"; then
    log "Done: $APP runs under systemd as $DEPLOY_USER."
    exit 0
  fi
  [[ $i -eq 30 ]] && break
  sleep 1
done
journalctl -u "$APP" -n 40 --no-pager >&2 || true
die "$APP did not answer on port $PORT (logs above): fix it, then run again or 'systemctl restart $APP'"
