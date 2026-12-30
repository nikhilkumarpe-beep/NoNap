#!/usr/bin/env bash
# Run one managed backend alongside Expo. Leave other processes alone.
set -euo pipefail
root="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$root"
if [[ ! -x backend/.venv/bin/python || ! -x app/node_modules/.bin/expo ]]; then
  echo "Missing dependencies. Run bash scripts/setup.sh first." >&2
  exit 1
fi

backend/.venv/bin/python -c 'import socket; s = socket.socket(); s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1); s.bind(("127.0.0.1", 8765)); s.close()' || { echo "Port 8765 is unavailable." >&2; exit 1; }

bash start_services.sh &
backend_pid=$!
cleanup() {
  kill "$backend_pid" 2>/dev/null || true
  wait "$backend_pid" 2>/dev/null || true
}
trap cleanup EXIT
trap 'exit 130' INT TERM

for attempt in {1..90}; do
  if ! kill -0 "$backend_pid" 2>/dev/null; then
    echo "Backend exited. Check the logs above and port 8765." >&2
    exit 1
  fi
  if curl -fs --max-time 2 http://127.0.0.1:8765/ready >/dev/null; then
    cd app
    npm start
    exit 0
  fi
  sleep 1
done
echo "Backend did not become ready. Check model files and startup logs." >&2
exit 1
