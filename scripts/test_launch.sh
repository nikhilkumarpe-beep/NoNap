#!/usr/bin/env bash
# Exercise orchestration in an isolated project with a fake detector and Expo.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
cp restart_all.sh "$tmp/"
cd "$tmp"
mkdir -p backend/.venv/bin app/node_modules/.bin bin
ln -s "$(command -v python)" backend/.venv/bin/python
ln -s "$(command -v python)" app/node_modules/.bin/expo
cat > start_services.sh <<'SH'
echo "$$" > backend.pid
exec sleep 30
SH
cat > bin/curl <<'SH'
#!/usr/bin/env bash
test -f backend.pid
SH
cat > bin/npm <<'SH'
#!/usr/bin/env bash
test "$1" = start && kill -0 "$(cat ../backend.pid)" && touch launched
SH
chmod +x bin/*
PATH="$tmp/bin:$PATH" bash restart_all.sh
test -f app/launched
if kill -0 "$(cat backend.pid)" 2>/dev/null; then
  echo "Backend was left running" >&2
  exit 1
fi
