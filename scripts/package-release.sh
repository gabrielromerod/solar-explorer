#!/usr/bin/env bash
set -euo pipefail
test -f dist/index.html
test -f dist-server/server/index.js
# Build in a clean checkout. Never copy the working tree or local settings.
tar -czf solar.tar.gz dist dist-server package.json package-lock.json
tar -tzf solar.tar.gz | awk '/(^|\/)\.env|\.pem$|\.key$|\.map$/ { bad=1 } END { exit bad }'
shasum -a 256 solar.tar.gz > solar.sha256
shasum -a 256 -c solar.sha256
