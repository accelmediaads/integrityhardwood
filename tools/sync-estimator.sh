#!/usr/bin/env bash
# Pulls new commits from Brian's upstream repo (Alderleaf/HW-Estimator) into
# estimator/, and if tests + build pass, deploys to production and commits
# the sync. Safe to run repeatedly — no-ops if there's nothing new upstream.
#
# Exit codes: 0 = deployed or nothing new. 1 = upstream has changes but
# tests/build failed (working tree reverted, nothing pushed/deployed).
set -euo pipefail

SITE_ROOT="/Users/aaronbareither/Code/accelmediaads/Integrity Hardwood/files/integrity-hardwood-site"
ESTIMATOR_DIR="$SITE_ROOT/estimator"
UPSTREAM_URL="https://github.com/Alderleaf/HW-Estimator.git"
UPSTREAM_CLONE="$SITE_ROOT/.hw-estimator-upstream"
STATE_FILE="$SITE_ROOT/.hw-estimator-last-sync-sha"
NETLIFY_SITE_ID="2d8557bf-e5c2-4f50-aa04-7a54e3851fed"

cd "$SITE_ROOT"

if [ ! -d "$UPSTREAM_CLONE/.git" ]; then
  git clone --quiet "$UPSTREAM_URL" "$UPSTREAM_CLONE"
else
  git -C "$UPSTREAM_CLONE" fetch --quiet origin main
  git -C "$UPSTREAM_CLONE" checkout --quiet main
  git -C "$UPSTREAM_CLONE" reset --quiet --hard origin/main
fi

NEW_SHA=$(git -C "$UPSTREAM_CLONE" rev-parse main)
LAST_SHA=$(cat "$STATE_FILE" 2>/dev/null || echo "")

if [ "$NEW_SHA" = "$LAST_SHA" ]; then
  echo "NO_CHANGE: upstream still at $NEW_SHA"
  exit 0
fi

echo "CHANGE_DETECTED: $LAST_SHA -> $NEW_SHA"
echo "--- new commits ---"
if [ -n "$LAST_SHA" ]; then
  git -C "$UPSTREAM_CLONE" log --oneline "$LAST_SHA..$NEW_SHA"
else
  git -C "$UPSTREAM_CLONE" log --oneline -5
fi
echo "-------------------"

# Preserve local-only files that must never come from upstream.
ENV_BACKUP=$(mktemp)
cp "$ESTIMATOR_DIR/.env.local" "$ENV_BACKUP"

# Mirror new/changed files in (no --delete: handle removals explicitly below).
rsync -a --exclude='.git' --exclude='node_modules' --exclude='dist' \
  --exclude='.env.local' --exclude='.netlify' \
  "$UPSTREAM_CLONE"/ "$ESTIMATOR_DIR"/

cp "$ENV_BACKUP" "$ESTIMATOR_DIR/.env.local"
rm -f "$ENV_BACKUP"

# Re-apply our local noindex (the rsync above overwrites index.html and
# netlify.toml with upstream copies). estimator.integrity-hardwood.com is an
# internal tool and must not be indexed. Idempotent. Do NOT add a robots.txt
# Disallow: Google has to be able to fetch the page to see the noindex.
if ! grep -q 'name="robots"' "$ESTIMATOR_DIR/index.html"; then
  sed -i '' 's|^\( *\)<title>|\1<meta name="robots" content="noindex, nofollow" />\
\1<title>|' "$ESTIMATOR_DIR/index.html"
fi
if ! grep -q 'X-Robots-Tag' "$ESTIMATOR_DIR/netlify.toml"; then
  printf '\n[[headers]]\n  for = "/*"\n  [headers.values]\n    X-Robots-Tag = "noindex, nofollow"\n' >> "$ESTIMATOR_DIR/netlify.toml"
fi

# Remove files that exist locally (tracked, non-local-only) but no longer exist upstream.
UPSTREAM_FILES=$(cd "$UPSTREAM_CLONE" && find . -type f -not -path './.git/*' | sed 's|^\./||' | sort)
LOCAL_FILES=$(cd "$ESTIMATOR_DIR" && git ls-files | sort)
comm -13 <(echo "$UPSTREAM_FILES") <(echo "$LOCAL_FILES") | while read -r f; do
  [ -z "$f" ] && continue
  rm -f "$ESTIMATOR_DIR/$f"
done
# Clean up any directories that are now empty as a result.
find "$ESTIMATOR_DIR" -type d -empty -not -path '*/node_modules/*' -not -path '*/.git/*' -delete 2>/dev/null || true

cd "$ESTIMATOR_DIR"

fail() {
  echo "FAILED: $1"
  cd "$SITE_ROOT"
  git checkout --quiet -- estimator/ 2>/dev/null || true
  git clean --quiet -fd estimator/ 2>/dev/null || true
  exit 1
}

npm ci --silent || fail "npm ci"
npm test --silent || fail "npm test — a role/permission or other breaking change may need manual review before this can deploy"
rm -rf dist
npm run build --silent || fail "npm run build"

netlify deploy --prod --dir=dist --functions=netlify/functions --site="$NETLIFY_SITE_ID" || fail "netlify deploy"

cd "$SITE_ROOT"
git add estimator/
if git diff --cached --quiet -- estimator/; then
  echo "No file changes to commit (deployed content was already identical)."
else
  COMMIT_MSG="Sync estimator/ with upstream Alderleaf/HW-Estimator

$(git -C "$UPSTREAM_CLONE" log --oneline "${LAST_SHA:-$NEW_SHA}..$NEW_SHA" 2>/dev/null || echo "initial sync to $NEW_SHA")

Co-Authored-By: Claude Sonnet 5 <noreply@anthropic.com>"
  git commit --quiet -m "$COMMIT_MSG"
  git push --quiet origin main
fi

echo "$NEW_SHA" > "$STATE_FILE"
echo "DEPLOYED: estimator.integrity-hardwood.com now at upstream $NEW_SHA"
