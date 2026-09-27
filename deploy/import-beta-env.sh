#!/usr/bin/env bash
# Copy selected values from the beta's local env into deploy/.env.production.
# Only fills keys that are EMPTY (or placeholders) in the target; never overwrites.
# Never prints values - only key names.
#
#   deploy/import-beta-env.sh [source] [target]
#     source default: ~/Documents/NMT-Arena-Site/.env.docker
#     target default: deploy/.env.production
#
# Also parses the production Turnstile keys from the source's comment lines
#   #   site:   <site key>
#   #   secret: <secret>
# into NEXT_PUBLIC_TURNSTILE_SITE_KEY / TURNSTILE_SECRET_KEY (the uncommented
# values in .env.docker are Cloudflare test keys and are ignored).
set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
src="${1:-$HOME/Documents/NMT-Arena-Site/.env.docker}"
dst="${2:-$here/.env.production}"

[ -f "$src" ] || { echo "source not found: $src" >&2; exit 1; }
[ -f "$dst" ] || { echo "target not found: $dst (run deploy/generate-secrets.sh first)" >&2; exit 1; }

KEYS=(GOOGLE_CLIENT_ID GOOGLE_CLIENT_SECRET DISCORD_CLIENT_ID DISCORD_CLIENT_SECRET NEXT_PUBLIC_GA_ID TELEGRAM_BOT_TOKEN TELEGRAM_ADMIN_IDS)

strip() { # strip surrounding whitespace and one layer of quotes
  local v="$1"
  v="${v#"${v%%[![:space:]]*}"}"; v="${v%"${v##*[![:space:]]}"}"
  case "$v" in \"*\") v="${v#\"}"; v="${v%\"}" ;; \'*\') v="${v#\'}"; v="${v%\'}" ;; esac
  printf '%s' "$v"
}

src_var() { # value of KEY=... in source (last wins)
  local line
  line=$(grep -E "^[[:space:]]*$1=" "$src" | tail -n1 || true)
  strip "${line#*=}"
}

src_comment() { # value after "# <label>:" in a comment line of the source
  local line
  line=$(grep -iE "^[[:space:]]*#[[:space:]]*$1[[:space:]]*:" "$src" | head -n1 || true)
  line="${line#*:}"
  strip "$line"
}

dst_value() {
  local line
  line=$(grep -E "^$1=" "$dst" | tail -n1 || true)
  strip "${line#*=}"
}

needs_value() { case "$(dst_value "$1")" in "" | change-me*) return 0 ;; *) return 1 ;; esac; }

put() { # put KEY VALUE  (VALUE passed via env to avoid it appearing in argv of sed)
  local key="$1" tmp
  tmp=$(mktemp)
  NMT_VAL="$2" awk -v k="$key" '
    BEGIN { v = ENVIRON["NMT_VAL"]; done = 0 }
    index($0, k "=") == 1 { print k "=" v; done = 1; next }
    { print }
    END { if (!done) print k "=" v }
  ' "$dst" >"$tmp"
  cat "$tmp" >"$dst"
  rm -f "$tmp"
}

umask 077
imported=() skipped=() missing=()

consider() { # consider KEY VALUE
  if [ -z "$2" ]; then missing+=("$1"); return; fi
  if needs_value "$1"; then put "$1" "$2"; imported+=("$1"); else skipped+=("$1"); fi
}

for key in "${KEYS[@]}"; do
  consider "$key" "$(src_var "$key")"
done
consider NEXT_PUBLIC_TURNSTILE_SITE_KEY "$(src_comment site)"
consider TURNSTILE_SECRET_KEY "$(src_comment secret)"

chmod 600 "$dst"
echo "imported (were empty):       ${imported[*]:-(none)}"
echo "kept (already set in target): ${skipped[*]:-(none)}"
echo "not found in source:          ${missing[*]:-(none)}"
echo "note: NEXT_PUBLIC_* changes need a rebuild (deploy/deploy.sh)."
echo "      Turnstile is enforced only with CAPTCHA_ENABLED=true in $dst."
