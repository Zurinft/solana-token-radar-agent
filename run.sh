#!/usr/bin/env bash
# Start (or restart) the Token Radar web UI in the background. Needs COINGECKO_API_KEY in the
# environment or in ./.env (git-ignored). The key is never printed.
cd "$(dirname "$0")"
mkdir -p logs data
if [ -f .env ]; then set -a; . ./.env; set +a; fi
if [ -z "$COINGECKO_API_KEY" ]; then echo "COINGECKO_API_KEY is not set (export it or put it in .env)"; exit 1; fi
PORT="${PORT:-4177}"
if [ -f logs/server.pid ] && kill -0 "$(cat logs/server.pid)" 2>/dev/null; then kill "$(cat logs/server.pid)"; sleep 0.5; fi
PORT=$PORT nohup node server/index.js > logs/server.log 2>&1 &
echo $! > logs/server.pid
sleep 1
echo "Token Radar running on http://127.0.0.1:$PORT (pid $(cat logs/server.pid), logs/server.log)"
