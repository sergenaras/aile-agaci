#!/usr/bin/env bash
set -e
cd "$(dirname "$0")"

if ! command -v node >/dev/null 2>&1; then
  echo "Node.js bulunamadı. Lütfen Node.js (v18+) kurun: https://nodejs.org"
  exit 1
fi

if [ ! -d "dist" ]; then
  if [ ! -d "node_modules" ]; then
    echo "Bağımlılıklar kuruluyor..."
    npm install
  fi
  echo "Arayüz derleniyor..."
  npm run build
fi

node server.mjs
