#!/usr/bin/env bash
# Gera os PNG a partir dos SVG (precisa do rsvg-convert). Uso: npm run icons --workspace=apps/web
set -euo pipefail
cd "$(dirname "$0")/.."
png() { rsvg-convert -w "$2" -h "$2" "$1" -o "public/$3"; }
png public/favicon.svg 192 pwa-192.png
png public/favicon.svg 512 pwa-512.png
png icons/maskable.svg 512 pwa-maskable.png
png icons/apple.svg 180 apple-touch-icon.png
