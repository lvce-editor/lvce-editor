#!/usr/bin/env bash

set -euo pipefail

readonly dmg_path="${1:-packages/build/.tmp/releases/lvce-arm64.dmg}"

: "${APPLE_API_KEY:?APPLE_API_KEY is required}"
: "${APPLE_API_KEY_ID:?APPLE_API_KEY_ID is required}"
: "${APPLE_API_ISSUER:?APPLE_API_ISSUER is required}"

if [[ ! -f "$dmg_path" ]]; then
  echo "macOS DMG not found: $dmg_path" >&2
  exit 1
fi

readonly credentials=(
  --key "$APPLE_API_KEY"
  --key-id "$APPLE_API_KEY_ID"
  --issuer "$APPLE_API_ISSUER"
)

submit_output="$(mktemp)"
readonly submit_output
trap 'rm -f "$submit_output"' EXIT

submit_exit_code=0
xcrun notarytool submit "$dmg_path" "${credentials[@]}" --wait | tee "$submit_output" || submit_exit_code=$?

submission_id="$(awk '$1 == "id:" { id = $2 } END { print id }' "$submit_output")"
readonly submission_id
submission_status="$(awk '$1 == "status:" { status = $2 } END { print status }' "$submit_output")"
readonly submission_status

# notarytool exits with 0 when Apple finishes processing a submission, even if
# the submission was not accepted. The reason is only available in the log.
if [[ "$submit_exit_code" != 0 || "$submission_status" != Accepted ]]; then
  echo "Apple did not accept $dmg_path for notarization (status: ${submission_status:-unknown}, notarytool exit code: $submit_exit_code)" >&2
  if [[ -n "$submission_id" ]]; then
    echo "Notary log for submission $submission_id:" >&2
    xcrun notarytool log "$submission_id" "${credentials[@]}" >&2 || echo "The notary log could not be fetched" >&2
  fi
  exit 1
fi

xcrun stapler staple "$dmg_path"
