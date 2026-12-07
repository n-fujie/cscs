#!/usr/bin/env bash
# Start CSCS Access (including Research Credit Sharing) locally on a Mac.
#
#   ./scripts/start-local.sh          start DB, migrate, build, serve on http://localhost:3020
#   ./scripts/start-local.sh --seed   also (re)load the fictional demo data first
#   ./scripts/start-local.sh --dev    run the dev server instead of a production build
#
# Needs: Node 24, Homebrew postgresql@17, and .env.local (copy .env.example and fill it in).
# This script never prints or reads the values in .env.local; tsx/next load it themselves.
set -euo pipefail
cd "$(dirname "$0")/.."

SEED=0; DEV=0
for a in "$@"; do
  case "$a" in
    --seed) SEED=1 ;;
    --dev) DEV=1 ;;
    *) echo "unknown option: $a" >&2; exit 2 ;;
  esac
done

PG17=/opt/homebrew/opt/postgresql@17/bin
if [ -x "$PG17/pg_ctl" ]; then export PATH="$PG17:$PATH"; fi
command -v pg_ctl >/dev/null || { echo "PostgreSQL not found. Install with: brew install postgresql@17" >&2; exit 1; }
command -v node >/dev/null || { echo "Node not found. Install Node 24." >&2; exit 1; }
[ -f .env.local ] || { echo "Missing .env.local. Run: cp .env.example .env.local  and fill DATABASE_URL and DEMO_PASSWORD." >&2; exit 1; }

[ -d node_modules ] || npm install

if [ ! -d .pgdata ]; then
  echo "Creating local database cluster in .pgdata (user cscs, port 54329)"
  initdb -D .pgdata -U cscs --auth=trust >/dev/null
fi
if ! pg_ctl -D .pgdata status >/dev/null 2>&1; then npm run db:start; fi
for i in $(seq 1 20); do pg_isready -h 127.0.0.1 -p 54329 >/dev/null 2>&1 && break; sleep 0.5; done
createdb -h 127.0.0.1 -p 54329 -U cscs cscs_access 2>/dev/null || true

npm run db:migrate
if [ "$SEED" = 1 ]; then
  npm run db:seed
  npm run db:seed:rcs
fi

if [ "$DEV" = 1 ]; then
  exec npm run dev
else
  npm run build
  echo "Open http://localhost:3020/en/rcs  (Ctrl+C to stop; 'npm run db:stop' stops the database)"
  exec npm run start
fi
