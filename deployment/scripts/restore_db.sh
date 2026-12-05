#!/usr/bin/env bash
set -euo pipefail

if [ -z "${DATABASE_URL:-}" ] || [ -z "${1:-}" ]; then
  echo "Usage: DATABASE_URL=... $0 <backup_file.sql>" >&2
  exit 1
fi

psql "$DATABASE_URL" -f "$1"
echo "Restored database from $1"
