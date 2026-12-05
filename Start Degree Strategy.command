#!/bin/zsh
set -eu
cd -- "${0:A:h}"
if [[ ! -x node_modules/.bin/vite ]]; then
  npm ci
fi
npm run build
npm run preview -- --port 4174 --strictPort --open
