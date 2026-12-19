#!/usr/bin/env bash
# One build, two homes: the web service serves the SPA at /, the API service
# serves the same build for /shops/<slug> pages. Copy the build across so the
# two never drift.
set -euo pipefail
cd "$(dirname "$0")/.."
npm --prefix frontend run build
rm -rf backend/static
mkdir -p backend/static
cp -r frontend/dist/. backend/static/
node ../vc/node_modules/vercel/dist/vc.js deploy --prod --yes
