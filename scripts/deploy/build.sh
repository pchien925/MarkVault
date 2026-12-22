#!/usr/bin/env bash
# Build MarkVault and pack it for the VPS.
#   ./scripts/deploy/build.sh           build + pack
#   ./scripts/deploy/build.sh --check   run lint/typecheck/tests first
# Output: deploy-pkg/ and deploy-pkg.tar.gz at the repo root.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT"

PKG="deploy-pkg"
TARBALL="deploy-pkg.tar.gz"

log() { printf '\033[1;34m==>\033[0m %s\n' "$*"; }

if [[ ! -d node_modules ]]; then
  log "Installing dependencies (npm ci)"
  npm ci
fi

if [[ "${1:-}" == "--check" ]]; then
  log "Running checks (lint + typecheck + test)"
  npm run check
fi

log "Building (next build)"
rm -rf .next
npm run build

[[ -f .next/standalone/server.js ]] || { echo "ERROR: .next/standalone/server.js missing. Is output: \"standalone\" set in next.config.ts?" >&2; exit 1; }

log "Assembling $PKG/"
rm -rf "$PKG" "$TARBALL"
mkdir -p "$PKG/.next"
cp -R .next/standalone/. "$PKG/"
cp -R .next/static "$PKG/.next/static"
if [[ -d public ]]; then
  mkdir -p "$PKG/public"
  cp -R public/. "$PKG/public/"
fi

# Sample docs, read at startup when DEMO_MODE=true (src/services/demo/seed.ts).
cp -R demo "$PKG/demo"

# Never ship local secrets or local data: production uses shared/.env and shared/data.
rm -rf "$PKG"/.env* "$PKG/.data"

log "Packing $TARBALL"
tar -czf "$TARBALL" -C "$PKG" .

log "Done: $TARBALL ($(du -h "$TARBALL" | cut -f1))"
