#!/bin/bash
# Builds the extension and packs one file for each store: netreward-chrome.zip and netreward-edge.zip.
set -e
cd "$(dirname "$0")"
npm run build
node pack.mjs
