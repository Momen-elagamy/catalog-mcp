#!/bin/sh
set -e

# One container serves the demo: a local Redis for cache and the Celery broker.
# Point REDIS_URL at a managed instance and this block is skipped.
case "${REDIS_URL:-redis://localhost:6379/0}" in
  redis://localhost*|redis://127.0.0.1*)
    redis-server --daemonize yes --save "" --appendonly no --port 6379
    ;;
esac

echo "applying migrations"
alembic upgrade head

echo "seeding demo data (idempotent)"
python -m app.seed

echo "starting celery worker and api"
celery -A app.worker.celery_app worker --loglevel=info --concurrency=1 --pool=solo &

exec uvicorn app.main:app --host 0.0.0.0 --port "${PORT:-8000}" --proxy-headers
