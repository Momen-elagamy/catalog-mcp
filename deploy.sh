#!/usr/bin/env bash
# One command: build, fold the build into the API's static dir, deploy production.
# Run from the repo root: ./deploy.sh
set -euo pipefail
cd "$(dirname "$0")"

npm --prefix frontend run build
rm -rf backend/static && mkdir -p backend/static && cp -r frontend/dist/. backend/static/
node /tmp/vc/node_modules/vercel/dist/vc.js deploy --prod --yes --token "$(cat /tmp/vt.txt)"
