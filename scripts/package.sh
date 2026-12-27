#!/bin/sh
# Builds the app and packs everything the laptop needs into release/expense-server.tar.gz
set -eu
cd "$(dirname "$0")/.."
npm run build
rm -rf release
mkdir -p release/expense-server
cp -r server/server.py server/install.sh server/Caddyfile server/setup server/systemd release/expense-server/
cp -r dist release/expense-server/web
rm -f release/expense-server/web/metadata.json
tar -C release -czf release/expense-server.tar.gz expense-server
echo "Created release/expense-server.tar.gz"
