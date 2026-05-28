#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"

# Zorg dat pnpm bestaat
if ! command -v pnpm >/dev/null 2>&1; then
  echo "pnpm niet gevonden. Installeer met: npm i -g pnpm  (of brew install pnpm)"
  exit 1
fi

# Dependencies installeren als node_modules ontbreekt
if [ ! -d node_modules ]; then
  echo "→ pnpm install"
  pnpm install
fi

# Chromium installeren als die nog niet binnen Playwright cache zit
PW_CACHE="${PLAYWRIGHT_BROWSERS_PATH:-$HOME/Library/Caches/ms-playwright}"
if ! ls "$PW_CACHE"/chromium-* >/dev/null 2>&1; then
  echo "→ playwright install chromium"
  pnpm exec playwright install chromium
fi

# Argument? dan direct uitvoeren, anders menu
if [ $# -gt 0 ]; then
  exec node cli.js "$@"
fi

echo
echo "LinkedIn Messaging CLI"
echo "  1) login   — eenmalig handmatig inloggen"
echo "  2) fetch   — conversaties → messages.md"
echo "  3) send    — antwoorden uit messages.md versturen"
echo "  q) afsluiten"
echo
read -r -p "Keuze: " choice

case "$choice" in
  1|login) exec node cli.js login ;;
  2|fetch) exec node cli.js fetch ;;
  3|send)  exec node cli.js send ;;
  q|Q|"") echo "Tot ziens."; exit 0 ;;
  *) echo "Onbekende keuze: $choice"; exit 1 ;;
esac
