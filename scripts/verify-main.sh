#!/usr/bin/env bash
# Run against the exact proposed commit, excluding local settings and build output.
set -euo pipefail
sha=$(git rev-parse --verify "$1^{commit}")
[[ $(node -p 'process.versions.node.split(".")[0]') == 24 ]]
gitleaks git --redact --log-opts="$sha"
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
git archive "$sha" | tar -xf - -C "$work"
cd "$work"
unset GIT_DIR GIT_WORK_TREE GIT_INDEX_FILE TEST_MONGODB_URI
npm ci --prefer-offline
npm audit --audit-level=high
npm run check
npm test
node --test infra/shutdown.test.mjs
# Ordinary verification needs no credentials. Approved packages must include Maps.
browser_key=''
if [[ ${APPROVED_SHA:-} == "$sha" ]]; then
  browser_key=$(gh variable get VITE_GOOGLE_MAPS_KEY --repo gabrielromerod/solar-explorer)
  test -n "$browser_key"
fi
VITE_DIGITAL_ONLY=true VITE_GOOGLE_MAPS_KEY="$browser_key" npm run build
npm run test:e2e -- --project=chromium
bash scripts/package-release.sh
if [[ ${APPROVED_SHA:-} == "$sha" ]]; then
  destination="${HOME}/.solar-releases/$sha"
  mkdir -p "$HOME/.solar-releases"
  mkdir "$destination"
  cp solar.tar.gz solar.sha256 "$destination/"
  echo "Approved delivery files: $destination"
fi
