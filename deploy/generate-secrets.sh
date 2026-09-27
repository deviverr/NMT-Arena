#!/usr/bin/env bash
# Generate a production env file with fresh secrets. Never prints secret values.
#   deploy/generate-secrets.sh [output]            create (refuses to overwrite)
#   deploy/generate-secrets.sh --update [output]   add keys missing from an existing file
#                                                   (from .env.production.example) and fill
#                                                   empty generated secrets; never changes
#                                                   a non-empty value
# Default output: deploy/.env.production. Requires only openssl.
set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
update=0
if [ "${1:-}" = "--update" ]; then update=1; shift; fi
out="${1:-$here/.env.production}"
example="$here/../.env.production.example"

rand_alnum() { openssl rand -base64 96 | tr -dc 'A-Za-z0-9' | head -c "$1"; }
b64url() { openssl base64 -A | tr '+/' '-_' | tr -d '='; }

jwt() { # jwt <role> <secret>
  local now exp header payload sig
  now=$(date +%s)
  exp=$((now + 10 * 365 * 24 * 3600))
  header=$(printf '{"alg":"HS256","typ":"JWT"}' | b64url)
  payload=$(printf '{"role":"%s","iss":"supabase","iat":%s,"exp":%s}' "$1" "$now" "$exp" | b64url)
  sig=$(printf '%s.%s' "$header" "$payload" | openssl dgst -sha256 -hmac "$2" -binary | b64url)
  printf '%s.%s.%s' "$header" "$payload" "$sig"
}

get_var() { # get_var FILE NAME -> value (quotes stripped), empty if missing
  local line
  line=$(grep -E "^$2=" "$1" | tail -n1 || true)
  line="${line#*=}"
  line="${line%\"}"; line="${line#\"}"
  printf '%s' "$line"
}

set_var() { # set_var FILE NAME VALUE (values are alnum/JWT-safe, no sed escaping needed)
  if grep -q "^$2=" "$1"; then
    sed -i.bak "s|^$2=.*|$2=$3|" "$1" && rm -f "$1.bak"
  else
    printf '%s=%s\n' "$2" "$3" >>"$1"
  fi
}

is_placeholder() { case "$1" in "" | change-me*) return 0 ;; *) return 1 ;; esac; }

umask 077

if [ "$update" -eq 0 ]; then
  if [ -e "$out" ]; then
    echo "refusing to overwrite existing $out (use --update to add missing keys)" >&2
    exit 1
  fi
  jwt_secret=$(rand_alnum 64)
  tmp=$(mktemp)
  cp "$example" "$tmp"
  set_var "$tmp" POSTGRES_PASSWORD "$(rand_alnum 40)"
  set_var "$tmp" JWT_SECRET "$jwt_secret"
  set_var "$tmp" ANON_KEY "$(jwt anon "$jwt_secret")"
  set_var "$tmp" SERVICE_ROLE_KEY "$(jwt service_role "$jwt_secret")"
  set_var "$tmp" CRON_SECRET "$(rand_alnum 48)"
  set_var "$tmp" ADMIN_RESET_PASSWORD "$(rand_alnum 32)"
  set_var "$tmp" PG_META_CRYPTO_KEY "$(rand_alnum 48)"
  mv "$tmp" "$out"
  chmod 600 "$out"
  echo "wrote $out"
  echo "next: deploy/import-beta-env.sh, then fill RESEND_API_KEY, LIQPAY_*, NEXT_PUBLIC_POSTHOG_KEY, store/donation URLs"
  exit 0
fi

# ---- --update: add missing keys, fill empty generated secrets ----
[ -f "$out" ] || { echo "no $out (run without --update first)" >&2; exit 1; }
added=()
while IFS= read -r line; do
  case "$line" in "" | \#*) continue ;; esac
  key="${line%%=*}"
  if ! grep -q "^$key=" "$out"; then
    printf '%s\n' "$line" >>"$out"
    added+=("$key")
  fi
done <"$example"

filled=()
for key in CRON_SECRET ADMIN_RESET_PASSWORD PG_META_CRYPTO_KEY; do
  if is_placeholder "$(get_var "$out" "$key")"; then
    set_var "$out" "$key" "$(rand_alnum 48)"
    filled+=("$key")
  fi
done
# The JWT keys are never regenerated here (that would log everyone out).
for key in POSTGRES_PASSWORD JWT_SECRET ANON_KEY SERVICE_ROLE_KEY; do
  if is_placeholder "$(get_var "$out" "$key")"; then
    echo "!! $key is empty/placeholder in $out - fix it manually" >&2
  fi
done
chmod 600 "$out"
echo "updated $out"
echo "added keys:     ${added[*]:-(none)}"
echo "generated keys: ${filled[*]:-(none)}"
