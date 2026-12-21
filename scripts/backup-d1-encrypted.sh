#!/usr/bin/env bash
set -Eeuo pipefail

ENVIRONMENT="${1:-}"
DATABASE="${2:-}"
OUTPUT_DIR="${3:-${RUNNER_TEMP:-/tmp}/amal-d1-backups}"

case "${ENVIRONMENT}:${DATABASE}" in
  staging:amal-staging|production:amal-production) ;;
  *)
    echo "::error::Refusing unknown D1 backup target: ${ENVIRONMENT}/${DATABASE}"
    exit 2
    ;;
esac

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
PLAIN="${OUTPUT_DIR}/amal-${ENVIRONMENT}-${STAMP}.sql"
ENCRYPTED="${OUTPUT_DIR}/amal-${ENVIRONMENT}-${STAMP}.sql.amal.enc"
trap 'rm -f "${PLAIN}"' EXIT

echo "Checking remote D1 target metadata for ${ENVIRONMENT}..."
INFO="$(pnpm --filter @amal/backend exec wrangler d1 info "${DATABASE}" --env "${ENVIRONMENT}" 2>&1)" || {
  printf '%s\n' "${INFO}"
  echo "::error::Unable to inspect remote D1 database ${DATABASE}."
  exit 1
}
printf '%s\n' "${INFO}"
if ! grep -Eiq 'version[[:space:]]*[:=][[:space:]]*production' <<<"${INFO}"; then
  echo "::error::D1 ${DATABASE} is not confirmed on the production storage backend; export blocked."
  exit 1
fi

echo "Exporting ${DATABASE} to the ephemeral runner workspace..."
pnpm --filter @amal/backend exec wrangler d1 export "${DATABASE}" --remote --env "${ENVIRONMENT}" --output "${PLAIN}"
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
