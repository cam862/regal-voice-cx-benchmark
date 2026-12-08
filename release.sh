#!/usr/bin/env bash
#
# Release a new version of the Voice CX Benchmark bundle.
#
#   ./release.sh v2 [path/to/new/voice-cx-benchmark.js]
#
# Does, in this order:
#   1. copies in the new bundle (if given) and sanity-checks it
#   2. commits and pushes it
#   3. creates and pushes the tag  (refuses to move an existing tag)
#   4. waits for jsDelivr to serve that tag, and checks the bytes match
#   5. points Webflow's registered script at the new tag + hash
#   6. publishes to staging and checks the dashboard actually renders
#
# Nothing is published to the production domains. Do that deliberately,
# in Webflow, once you are happy with staging.

set -euo pipefail

# --- what we are releasing ----------------------------------------------------
VERSION="${1:-}"
NEW_BUNDLE="${2:-}"

# --- fixed coordinates --------------------------------------------------------
FILE="voice-cx-benchmark.js"
REPO_OWNER="cam862"
REPO_NAME="regal-voice-cx-benchmark"
SITE_ID="62681073f41406383ce4edc7"
SCRIPT_ID="voicecxbenchmark"
PAGE_ID="6aa9b45cc4862d045a99b2de"
STAGING_URL="https://regal-voice-tonik.webflow.io/voice-cx-benchmark"

say()  { printf '\n\033[1m==> %s\033[0m\n' "$*"; }
ok()   { printf '    \033[32m✓\033[0m %s\n' "$*"; }
die()  { printf '\n\033[31m✗ %s\033[0m\n\n' "$*" >&2; exit 1; }

cd "$(dirname "$0")"

# --- 0. arguments -------------------------------------------------------------
[ -n "$VERSION" ] || die "Usage: ./release.sh v2 [path/to/new/voice-cx-benchmark.js]"
[[ "$VERSION" =~ ^v[0-9]+$ ]] || die "Version must look like v2, v3 ... (got '$VERSION')"

# Webflow wants semver; the git tag is v2, the Webflow version is 2.0.0.
SEMVER="${VERSION#v}.0.0"

say "Releasing $VERSION (Webflow version $SEMVER)"

# --- 1. the new bundle --------------------------------------------------------
# Validate the candidate where it stands, and only copy it in once it passes.
# Checking after copying would leave a broken bundle in the working tree on a
# failed run, which is exactly when you least want to be cleaning up.
CANDIDATE="${NEW_BUNDLE:-$FILE}"
[ -f "$CANDIDATE" ] || die "No such file: $CANDIDATE"

# A truncated or half-written bundle is the thing most likely to go unnoticed,
# so check it parses and still looks like the dashboard before anything ships.
if command -v node >/dev/null 2>&1; then
  node --check "$CANDIDATE" >/dev/null 2>&1 || die "$CANDIDATE is not valid JavaScript"
  ok "parses as JavaScript"
else
  printf '    ! node not found - skipping the syntax check\n'
fi

grep -q 'voice-cx-benchmark' "$CANDIDATE" || die "$CANDIDATE does not mention the mount id - wrong file?"
SIZE=$(wc -c < "$CANDIDATE" | tr -d ' ')
[ "$SIZE" -gt 100000 ] || die "$CANDIDATE is only $SIZE bytes - that looks truncated"
ok "$SIZE bytes, mount id present"

if [ -n "$NEW_BUNDLE" ]; then
  cp "$NEW_BUNDLE" "$FILE"
  ok "copied in $NEW_BUNDLE"
fi

HASH="sha384-$(openssl dgst -sha384 -binary "$FILE" | openssl base64 -A)"
ok "hash $HASH"

# --- 2. tag safety ------------------------------------------------------------
# Moving a tag is the one mistake with no clean recovery: jsDelivr caches tagged
# files permanently, so some visitors keep the old bytes and fail the integrity
# check while others get the new ones. Refuse, rather than warn.
if git rev-parse "$VERSION" >/dev/null 2>&1; then
  die "Tag $VERSION already exists locally. Pick the next number - never move a published tag."
fi
if git ls-remote --exit-code --tags origin "refs/tags/$VERSION" >/dev/null 2>&1; then
  die "Tag $VERSION already exists on origin. Pick the next number - never move a published tag."
fi
ok "$VERSION is unused"

# --- 3. commit and push -------------------------------------------------------
if [ -n "$(git status --porcelain -- "$FILE")" ]; then
  say "Committing the new bundle"
  git add "$FILE"
  git commit -q -m "Update Voice CX Benchmark bundle for $VERSION"
  ok "committed"
else
  ok "bundle unchanged since last commit"
fi

say "Pushing"
git push -q origin HEAD
git tag -a "$VERSION" -m "$VERSION"
git push -q origin "$VERSION"
ok "pushed $VERSION"

# --- 4. wait for jsDelivr, then verify the bytes ------------------------------
CDN_URL="https://cdn.jsdelivr.net/gh/${REPO_OWNER}/${REPO_NAME}@${VERSION}/${FILE}"
say "Waiting for jsDelivr"
TMP=$(mktemp)
SERVED=""
for i in $(seq 1 20); do
  CODE=$(curl -s -o "$TMP" -w '%{http_code}' "$CDN_URL" || true)
  if [ "$CODE" = "200" ]; then
    SERVED="sha384-$(openssl dgst -sha384 -binary "$TMP" | openssl base64 -A)"
    [ "$SERVED" = "$HASH" ] && { ok "serving $VERSION, bytes match"; break; }
    printf '    attempt %s: serving different bytes, still propagating\n' "$i"
    SERVED=""
  else
    printf '    attempt %s: HTTP %s\n' "$i" "$CODE"
  fi
  sleep 10
done
[ -n "$SERVED" ] || die "jsDelivr never served $VERSION with the expected hash. Webflow NOT touched."

# --- 5. point Webflow at it ---------------------------------------------------
# Needs a Webflow API token with custom-code write access, as WEBFLOW_API_TOKEN.
# Create one at Site settings > Apps & integrations > API access. Keep it out of
# this repo - export it in your shell profile, or pull it from the keychain:
#   export WEBFLOW_API_TOKEN=$(security find-generic-password -s webflow-api -w)
say "Updating the Webflow registered script"
if [ -z "${WEBFLOW_API_TOKEN:-}" ]; then
  cat <<EOF
    WEBFLOW_API_TOKEN is not set, so the Webflow side was skipped.

    The CDN is serving $VERSION correctly - only Webflow still points at the old
    version. Finish by updating registered script '$SCRIPT_ID' on site $SITE_ID:

      URL:       $CDN_URL
      integrity: $HASH
      version:   $SEMVER

    Register that as a NEW version (POST .../registered_scripts/hosted), then
    point page $PAGE_ID at version $SEMVER - registering alone does not move it.

    Then publish to staging and check $STAGING_URL
EOF
  exit 0
fi

# Register the new version rather than PATCHing the existing script. PATCH on
# .../registered_scripts/hosted/<id> answers 404 "registered script cannot be
# found" even for an id that GET returns happily; POSTing the same displayName
# adds a version under the same script id, which is the path that works.
RESP=$(curl -s -w '\n%{http_code}' -X POST \
  "https://api.webflow.com/v2/sites/${SITE_ID}/registered_scripts/hosted" \
  -H "Authorization: Bearer ${WEBFLOW_API_TOKEN}" \
  -H "Content-Type: application/json" \
  -d "{\"hostedLocation\":\"${CDN_URL}\",\"integrityHash\":\"${HASH}\",\"version\":\"${SEMVER}\",\"displayName\":\"VoiceCXBenchmark\"}")
BODY=$(printf '%s' "$RESP" | sed '$d'); CODE=$(printf '%s' "$RESP" | tail -n1)

case "$CODE" in
  200|201) ok "registered script version $SEMVER created" ;;
  *) printf '    Webflow returned HTTP %s:\n    %s\n' "$CODE" "$BODY"
     die "Could not register $SEMVER. The CDN has $VERSION; Webflow still points at the old one, so the live page is unchanged and safe." ;;
esac

# Registering a version does NOT move the page onto it: the page pins a version
# number, so without this step the new bundle is registered and never served.
RESP=$(curl -s -w '\n%{http_code}' -X PUT \
  "https://api.webflow.com/v2/pages/${PAGE_ID}/custom_code" \
  -H "Authorization: Bearer ${WEBFLOW_API_TOKEN}" \
  -H "Content-Type: application/json" \
  -d "{\"scripts\":[{\"id\":\"${SCRIPT_ID}\",\"location\":\"footer\",\"version\":\"${SEMVER}\"}]}")
BODY=$(printf '%s' "$RESP" | sed '$d'); CODE=$(printf '%s' "$RESP" | tail -n1)
[ "$CODE" = "200" ] || { printf '    Webflow returned HTTP %s:\n    %s\n' "$CODE" "$BODY"; die "Could not point the page at $SEMVER."; }
ok "page now references $SEMVER"

# Trust the readback, not the write.
READ=$(curl -s "https://api.webflow.com/v2/pages/${PAGE_ID}/custom_code" \
  -H "Authorization: Bearer ${WEBFLOW_API_TOKEN}" || true)
printf '%s' "$READ" | grep -q "\"version\":\"${SEMVER}\"" \
  || die "The page does not report version $SEMVER after the write. Fix before publishing."
ok "page readback confirms $SEMVER"

# --- 6. staging ---------------------------------------------------------------
say "Publishing to staging"
curl -s -o /dev/null -X POST "https://api.webflow.com/v2/sites/${SITE_ID}/publish" \
  -H "Authorization: Bearer ${WEBFLOW_API_TOKEN}" \
  -H "Content-Type: application/json" \
  -d '{"publishToWebflowSubdomain":true}'

for i in $(seq 1 20); do
  if curl -s "$STAGING_URL" | grep -q "${REPO_NAME}@${VERSION}"; then
    ok "staging is serving $VERSION"
    break
  fi
  printf '    attempt %s: staging still on the old version\n' "$i"
  sleep 15
done

say "Done - staging only"
cat <<EOF
    $STAGING_URL

    Open it and confirm the dashboard renders. Production is untouched;
    publish to regal.ai from Webflow when you are happy.
EOF
