#!/bin/sh
# Keeps the demo alive while this machine is running. A sandbox restart kills
# this too, which is why the tunnel URL changes: quick tunnels cannot outlive
# the host they run on.
cd /workspace/catalog-mcp/backend || exit 1
while true; do
  if ! pgrep -f 'uvicorn app.main:app' >/dev/null 2>&1; then
    REALTIME=false INLINE_TASKS=true REDIS_URL=none DATABASE_URL=sqlite:////tmp/catalog.db \
    AUTO_SEED=true ADMIN_EMAIL=momenelagamy12@gmail.com OTP_PROVIDER=console OTP_DEBUG=true \
    setsid nohup python3 -m uvicorn app.main:app --host 127.0.0.1 --port 8000 >> /tmp/uvicorn.log 2>&1 &
    sleep 6
  fi
  if ! pgrep -f 'cloudflared tunnel' >/dev/null 2>&1; then
    rm -f /tmp/cf.log
    setsid nohup /tmp/cloudflared tunnel --url http://127.0.0.1:8000 --no-autoupdate >> /tmp/cf.log 2>&1 &
    sleep 12
    grep -o 'https://[a-z0-9-]*\.trycloudflare\.com' /tmp/cf.log | head -1 > /tmp/current-url.txt
  fi
  sleep 20
done
