#!/bin/bash
cd "$(dirname "$0")" || exit 1

if ! command -v node >/dev/null 2>&1; then
  echo "Node.js bulunamadı. Lütfen Node.js (v18+) kurun: https://nodejs.org"
  read -r -p "Kapatmak için Enter'a basın..."
  exit 1
fi

if [ ! -d "dist" ]; then
  if [ ! -d "node_modules" ]; then
    echo "Bağımlılıklar kuruluyor..."
    npm install || exit 1
  fi
  echo "Arayüz derleniyor..."
  npm run build || exit 1
fi

node server.mjs
