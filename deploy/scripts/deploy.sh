#!/bin/bash
# Usage: deploy.sh <40-character commit SHA> <64-character archive SHA-256>
source /usr/local/lib/clientflow/release.sh || exit 1

[[ $# == 2 && $1 =~ ^[0-9a-f]{40}$ && $2 =~ ^[0-9a-f]{64}$ ]] || fail "Invalid release arguments"
commit=$1
checksum=$2
target=$releases/$commit
begin_release

# Keep current, previous and one additional verified release.
prune() {
    local marker dir extra=0
    while read -r timestamp marker; do
        dir=${marker%/.verified}
        [[ $dir =~ ^/opt/clientflow/releases/[0-9a-f]{40}$ ]] || continue
        [[ $dir != "$target" && $dir != "$old_current" ]] || continue
        if (( extra == 0 )); then
            extra=1
        else
            rm -rf -- "$dir" || echo "Could not prune $dir" >&2
        fi
    done < <(find "$releases" -mindepth 2 -maxdepth 2 -type f -name .verified -printf '%T@ %p\n' | sort -rn)
}

if [[ -e $target || -L $target ]]; then
    [[ ! -L $target && -f $target/.verified && $(<"$target/.verified") == "$checksum" ]] ||
        fail "Existing commit is incomplete or has a different checksum"
else
    # This root-owned file contains only the designated private bucket name.
    bucket=$(</etc/clientflow/release-bucket)
    [[ $bucket =~ ^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$ ]] || fail "Invalid bucket name"
    free_kb=$(df -Pk "$base" | awk 'END { print $4 }')
    (( free_kb >= 524288 )) || fail "At least 512 MiB free space required"

    archive=$work/release.tar.gz
    # Bound the download time and file size (128 MiB in Bash's 1 KiB units).
    (ulimit -f 131072
     timeout 180 aws s3api get-object --region ap-southeast-2 --no-cli-pager \
        --bucket "$bucket" --key "releases/$commit.tar.gz" "$archive" >/dev/null)
    printf '%s  %s\n' "$checksum" "$archive" | sha256sum --check --status ||
        fail "Artifact checksum mismatch"
    # Bound memory use even if the archive contains oversized metadata.
    (ulimit -v 262144
     timeout 120 python3 -I /usr/local/lib/clientflow/extract.py "$archive" "$work/release")
    new_release=$target
    mv -T -- "$work/release" "$target"
fi

activate "$target"
if [[ $target != "$old_current" ]]; then prune; fi
