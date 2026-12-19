#!/bin/bash
set -e
cd frontend
npm ci
npm run build
cd ..
rm -rf public
mkdir -p public
cp -r frontend/dist/* public/
echo "static bundle in public/"
