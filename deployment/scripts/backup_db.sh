#!/usr/bin/env bash
set -euo pipefail

if [ -z "${DATABASE_URL:-}" ]; then
  echo "Error: DATABASE_URL is required" >&2
  exit 1
fi

OUT_FILE="${1:-qbd_backup_$(date +%Y%m%d_%H%M%S).sql}"
pg_dump "$DATABASE_URL" --no-owner --no-acl -f "$OUT_FILE"
echo "Backup written to $OUT_FILE"
