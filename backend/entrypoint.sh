#!/bin/sh
set -e

DB_ENGINE_LOWER=$(printf '%s' "${DB_ENGINE:-mysql}" | tr '[:upper:]' '[:lower:]')

if [ "$DB_ENGINE_LOWER" != "sqlite" ]; then
  echo "Waiting for database (${MYSQL_HOST:-db}:${MYSQL_PORT:-3306})..."
  python - <<'PY'
import os
import sys
import time
import pymysql

host = os.getenv("MYSQL_HOST", "db")
port = int(os.getenv("MYSQL_PORT", "3306"))
user = os.getenv("MYSQL_USER", "tasks_user")
password = os.getenv("MYSQL_PASSWORD", "tasks_password")
database = os.getenv("MYSQL_DATABASE", "tasks_db")
max_attempts = int(os.getenv("DB_WAIT_ATTEMPTS", "30"))
delay = float(os.getenv("DB_WAIT_INTERVAL", "2"))

for attempt in range(1, max_attempts + 1):
    try:
        conn = pymysql.connect(
            host=host,
            port=port,
            user=user,
            password=password,
            database=database,
            connect_timeout=5,
        )
        conn.close()
        print("Database is ready.")
        sys.exit(0)
    except Exception as exc:
        print(f"Database not ready (attempt {attempt}/{max_attempts}): {exc}")
        time.sleep(delay)

print("Timed out waiting for database.", file=sys.stderr)
sys.exit(1)
PY
fi

RUN_MIGRATIONS_LOWER=$(printf '%s' "${RUN_MIGRATIONS:-true}" | tr '[:upper:]' '[:lower:]')
if [ "$RUN_MIGRATIONS_LOWER" = "true" ] || [ "$RUN_MIGRATIONS_LOWER" = "1" ] || [ "$RUN_MIGRATIONS_LOWER" = "yes" ]; then
  echo "Applying Django migrations..."
  python manage.py migrate --noinput
fi

exec "$@"
