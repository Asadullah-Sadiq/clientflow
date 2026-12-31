#!/usr/bin/env bash
set -euo pipefail

[[ $(node -p 'process.platform + "/" + process.arch') == linux/x64 ]] ||
    { echo "Build the release on Linux x64." >&2; exit 1; }
: "${RUNNER_TEMP:?Missing runner temporary directory}"

npm ci --prefix frontend
npm run build --prefix frontend
npm ci --prefix backend --omit=dev --no-bin-links

archive=$RUNNER_TEMP/clientflow.tar.gz
# Allow only regular runtime files. Keep paths relative for the server extractor.
find frontend/dist backend/src backend/node_modules backend/package.json backend/package-lock.json \
    \( -type d \( -name .bin -o -name test -o -name tests -o -name __tests__ \) -prune \) -o \
    \( -type f ! -name '*.test.*' ! -name '*.spec.*' -print0 \) |
    LC_ALL=C sort -z |
    tar --null --verbatim-files-from --no-recursion --hard-dereference \
        --owner=0 --group=0 --numeric-owner --mtime=@0 --format=gnu -cf - -T - |
    gzip -n > "$archive"

[[ $(stat -c '%s' "$archive") -le $((128 * 1024 * 1024)) ]] ||
    { echo "Release exceeds the server download limit." >&2; exit 1; }
validated=$(mktemp -d "$RUNNER_TEMP/clientflow-validation.XXXXXXXX")
python3 -I deploy/scripts/extract.py "$archive" "$validated/release"
sha256sum < "$archive" | cut -d ' ' -f 1 > "$RUNNER_TEMP/clientflow.sha256"
