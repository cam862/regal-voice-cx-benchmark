#!/usr/bin/env bash
#
# Make a fresh Ceros flex export independent of Ceros, then prove it.
#
#   ./de-ceros.sh /path/to/extracted/export
#
# Ceros exports the experience with its analytics beacon ENABLED. Every
# re-export silently turns it back on, so this runs after every export,
# before the files go anywhere near the repo.
#
# What it does NOT touch: Regal's own GTM/GA tags. Those are a marketing
# decision, not a Ceros dependency - see the notes it prints at the end.

set -euo pipefail

DIR="${1:-}"
[ -n "$DIR" ] || { echo "Usage: ./de-ceros.sh /path/to/extracted/export" >&2; exit 1; }
[ -d "$DIR" ] || { echo "Not a directory: $DIR" >&2; exit 1; }

ok()   { printf '    \033[32m✓\033[0m %s\n' "$*"; }
warn() { printf '    \033[33m!\033[0m %s\n' "$*"; }
die()  { printf '\n\033[31m✗ %s\033[0m\n\n' "$*" >&2; exit 1; }

printf '\n\033[1m==> Disabling the Ceros analytics beacon\033[0m\n'

shopt -s nullglob
HTML=("$DIR"/*.html)
[ ${#HTML[@]} -gt 0 ] || die "No .html files in $DIR - wrong directory?"

CHANGED=0
for f in "${HTML[@]}"; do
  base=$(basename "$f")
  if grep -q '"cerosAnalytics":{"enabled":true' "$f"; then
    # Narrow, exact replacement. Anchored on the full key so it cannot
    # match googleAnalytics or any other "enabled":true in the config.
    perl -pi -e 's/"cerosAnalytics":\{"enabled":true/"cerosAnalytics":{"enabled":false/g' "$f"
    ok "$base - beacon disabled"
    CHANGED=$((CHANGED + 1))
  elif grep -q '"cerosAnalytics":{"enabled":false' "$f"; then
    ok "$base - already disabled"
  else
    warn "$base - no cerosAnalytics block found (export format may have changed)"
  fi
done

# Verify: not one enabled beacon may survive.
if grep -rq '"cerosAnalytics":{"enabled":true' "$DIR"; then
  die "A beacon is still enabled after patching. Do not ship this."
fi
ok "no enabled Ceros beacon anywhere in the export"

printf '\n\033[1m==> Centring section padding\033[0m\n'

# Ceros authors the recap sections with 320px of left padding against
# 160px on the right, which leaves the content a constant 80px right of
# centre on any screen wider than 1280px. Below that it already switches
# to symmetric values, so only the base rule needs correcting.
#
# The value lives in three places and all three have to move: the CML
# padding="..." attribute (which the runtime hydrates from, and which is
# the one that actually decides the layout), the --cml-padding shorthand
# and the --cml-padding-left longhand, in both the HTML and the manifest.
# centre-sections.py explains why, and why pages with bespoke per-element
# padding match nothing and are left alone. It is idempotent and fails
# loudly if anything asymmetric survives.
"$(cd "$(dirname "$0")" && pwd)/centre-sections.py" "$DIR"

printf '\n\033[1m==> Remaining Ceros references\033[0m\n'
# These are expected and harmless: the manifests are build artifacts that
# the pages never fetch (verified by network trace), and the vendored
# flex-*.js runtime is Ceros code served from our own origin.
for host in api.ceros.com media.cdn.ceros.site regal-ai.ceros.site; do
  n=$(grep -rl "$host" "$DIR" 2>/dev/null | wc -l | tr -d ' ')
  files=$(grep -rl "$host" "$DIR" 2>/dev/null | xargs -I{} basename {} 2>/dev/null | sort -u | paste -sd, -)
  if [ "$n" -gt 0 ]; then
    printf '    %-24s in %s file(s): %s\n' "$host" "$n" "${files:-?}"
  fi
done

cat <<'EOF'

    api.ceros.com        inert once the beacon is disabled - the URL is
                         still in the config but is never called.
    media.cdn.ceros.site manifests only. The pages load fonts from
                         assets/fonts/, never the CDN.
    regal-ai.ceros.site  a canonical URL in the manifests only; there is
                         no <link rel="canonical"> in the HTML.

==> Still worth a decision (NOT Ceros dependencies)

    GTM-T56F8S9 loads inside the export. Where this is iframed into a
    Regal page that already loads GTM, the container loads twice and
    pageviews are counted twice.

    <meta name="robots" content="index, follow"> means a public copy of
    this export can be indexed and compete with the regal.ai page.

EOF
printf '\033[1m==> Done - %s file(s) changed\033[0m\n\n' "$CHANGED"
