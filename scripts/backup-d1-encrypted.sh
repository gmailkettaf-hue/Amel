#!/usr/bin/env bash
set -Eeuo pipefail

ENVIRONMENT="${1:-}"
DATABASE="${2:-}"
OUTPUT_DIR="${3:-${RUNNER_TEMP:-/tmp}/amal-d1-backups}"

case "${ENVIRONMENT}:${DATABASE}" in
  staging:amal-staging)
    WRANGLER_FILTER="@amal/backend"
    WRANGLER_CONFIG=""
    EXPECTED_DATABASE_ID="b6870cc2-4bb6-407e-a38b-01bd36b8ee3d"
    BACKUP_PREFIX="amal-staging"
    ;;
  production:amal-production)
    WRANGLER_FILTER="@amal/backend"
    WRANGLER_CONFIG=""
    EXPECTED_DATABASE_ID="3393dfa5-40e0-4fed-8e8c-54deeeff8472"
    BACKUP_PREFIX="amal-production"
    ;;
  staging:amal-community-staging)
    WRANGLER_FILTER="@amal/community-backend"
    WRANGLER_CONFIG="wrangler.toml"
    EXPECTED_DATABASE_ID="aca1f1f3-0f7e-4e94-a238-c92720be80ae"
    BACKUP_PREFIX="amal-community-staging"
    ;;
  production:amal-community)
    WRANGLER_FILTER="@amal/community-backend"
    WRANGLER_CONFIG="wrangler.toml"
    EXPECTED_DATABASE_ID="a59d7195-62cf-4d48-8a54-28e285caa654"
    BACKUP_PREFIX="amal-community-production"
    ;;
  *)
    echo "::error::Refusing unknown D1 backup target: ${ENVIRONMENT}/${DATABASE}"
    exit 2
    ;;
esac

wrangler() {
  if [[ -n "${WRANGLER_CONFIG}" ]]; then
    pnpm --filter "${WRANGLER_FILTER}" exec wrangler --config "${WRANGLER_CONFIG}" "$@"
  else
    pnpm --filter "${WRANGLER_FILTER}" exec wrangler "$@"
  fi
}

: "${CLOUDFLARE_API_TOKEN:?CLOUDFLARE_API_TOKEN is required}"
: "${CLOUDFLARE_ACCOUNT_ID:?CLOUDFLARE_ACCOUNT_ID is required}"
: "${AMAL_BACKUP_ENCRYPTION_KEY:?AMAL_BACKUP_ENCRYPTION_KEY is required}"

if ! [[ "${AMAL_BACKUP_ENCRYPTION_KEY}" =~ ^[A-Fa-f0-9]{64}$ ]]; then
  echo "::error::AMAL_BACKUP_ENCRYPTION_KEY must contain exactly 64 hexadecimal characters."
  exit 2
fi

mkdir -p "${OUTPUT_DIR}"
chmod 700 "${OUTPUT_DIR}"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)-${BASHPID}"
PLAIN="${OUTPUT_DIR}/${BACKUP_PREFIX}-${STAMP}.sql"
ENCRYPTED="${OUTPUT_DIR}/${BACKUP_PREFIX}-${STAMP}.sql.amal.enc"
trap 'rm -f "${PLAIN}"' EXIT

echo "Checking remote D1 target metadata for ${ENVIRONMENT}..."
INFO="$(wrangler d1 info "${DATABASE}" --env "${ENVIRONMENT}" 2>&1)" || {
  printf '%s\n' "${INFO}"
  echo "::error::Unable to inspect remote D1 database ${DATABASE}."
  exit 1
}
printf '%s\n' "${INFO}"
# Wrangler 4.177.0's `d1 info` output does not expose a backend
# version field. Verify the exact database name AND immutable D1 UUID
# declared in wrangler.toml instead of grepping for a nonexistent field.
if ! grep -Fq "${DATABASE}" <<<"${INFO}" || ! grep -Fq "${EXPECTED_DATABASE_ID}" <<<"${INFO}"; then
  echo "::error::D1 metadata does not match the pinned database name and UUID; export blocked."
  exit 1
fi

echo "Discovering exportable tables without touching the live schema..."
if ! SCHEMA_JSON="$(wrangler d1 execute "${DATABASE}" --remote --env "${ENVIRONMENT}" --json --command "SELECT name, sql FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name <> '_cf_KV' ORDER BY name" 2>&1)"; then
  printf '%s\n' "${SCHEMA_JSON}"
  echo "::error::Unable to inspect remote D1 schema for ${DATABASE}; export stopped before any database changes."
  exit 1
fi
mapfile -t ALL_TABLES < <(jq -r '.[0].results[]?.name // empty' <<<"${SCHEMA_JSON}")
mapfile -t VIRTUAL_TABLES < <(jq -r '.[0].results[]? | select((.sql // "") | test("^CREATE VIRTUAL TABLE"; "i")) | .name' <<<"${SCHEMA_JSON}")

for virtual_table in "${VIRTUAL_TABLES[@]}"; do
  if [[ "${virtual_table}" != "catalog_search_fts" ]]; then
    echo "::error::Unsupported virtual table detected: ${virtual_table}. Backup stopped without changing the database."
    exit 1
  fi
done

TABLE_ARGS=()
TABLE_COUNT=0
for table in "${ALL_TABLES[@]}"; do
  case "${table}" in
    sqlite_*|_cf_KV) continue ;;
  esac
  skip_table=false
  for virtual_table in "${VIRTUAL_TABLES[@]}"; do
    if [[ "${table}" == "${virtual_table}" || "${table}" == "${virtual_table}_"* ]]; then
      skip_table=true
      break
    fi
  done
  if [[ "${skip_table}" == false ]]; then
    TABLE_ARGS+=(--table "${table}")
    TABLE_COUNT=$((TABLE_COUNT + 1))
  fi
done

if [[ ${TABLE_COUNT} -eq 0 ]]; then
  echo "::error::No ordinary D1 tables were discovered; backup stopped."
  exit 1
fi

echo "Exporting ${TABLE_COUNT} ordinary D1 tables. Derived FTS5 index will be rebuilt from catalog source tables during restore."
wrangler d1 export "${DATABASE}" --remote --env "${ENVIRONMENT}" --output "${PLAIN}" "${TABLE_ARGS[@]}"
test -s "${PLAIN}"

echo "Encrypting D1 export with AES-256-GCM..."
node scripts/d1-backup-crypto.mjs encrypt "${PLAIN}" "${ENCRYPTED}"
test -s "${ENCRYPTED}"
rm -f "${PLAIN}"
trap - EXIT

(
  cd "${OUTPUT_DIR}"
  sha256sum "$(basename "${ENCRYPTED}")" > "$(basename "${ENCRYPTED}").sha256"
)

echo "Encrypted backup ready: $(basename "${ENCRYPTED}")"
