# Shared by deploy.sh and rollback.sh. Install all helpers as root-owned files.
set -euo pipefail
export PATH=/usr/local/bin:/usr/bin:/bin
umask 022
base=/opt/clientflow
releases=$base/releases
service=clientflow.service
site=https://3.27.47.227
current=$base/current
previous=$base/previous

fail() {
    echo "ClientFlow: $*" >&2
    exit 1
}

read_release() {
    local link=$1 target
    if [[ ! -L $link ]]; then
        [[ ! -e $link ]] || fail "Expected a release symlink"
        return 0
    fi
    target=$(readlink "$link")
    [[ $target =~ ^/opt/clientflow/releases/[0-9a-f]{40}$ &&
       -d $target && ! -L $target && -f $target/.verified ]] || fail "Invalid release link"
    echo "$target"
}

switch_link() {
    local target=$1 link=$2
    if [[ -z $target ]]; then
        rm -f -- "$link"
    else
        ln -s -- "$target" "$work/next"
        mv -Tf -- "$work/next" "$link"
    fi
}

healthy() {
    local -a curl_args=(-fsS --noproxy '*' --connect-timeout 3 --max-time 12)
    # Connect to local Nginx even on EC2 with a NAT-mapped public address.
    # curl still verifies the certificate against the public IP.
    local -a https_args=(--connect-to 3.27.47.227:443:127.0.0.1:443)
    local url code
    systemctl is-active --quiet "$service" || return 1
    for url in http://127.0.0.1:5000/api/health "$site/api/health"; do
        code=$(curl "${curl_args[@]}" "${https_args[@]}" -o "$work/health" -w '%{http_code}' "$url") || return 1
        [[ $code == 200 ]] || return 1
        python3 -I -c 'import json,sys
data=json.load(sys.stdin)
sys.exit(0 if all(data.get(k)=="ok" for k in ("status","backend","firestore")) else 1)' < "$work/health" || return 1
    done
    code=$(curl "${curl_args[@]}" "${https_args[@]}" -o "$work/index" -w '%{http_code}' "$site/") || return 1
    [[ $code == 200 ]] && cmp -s "$work/index" "$current/frontend/dist/index.html"
}

restart_and_verify() {
    systemctl restart "$service" || return 1
    for delay in 1 2 3 5 8; do
        sleep "$delay"
        if healthy; then return 0; fi
    done
    return 1
}

finish() {
    local status=$?
    trap - EXIT
    trap '' INT TERM HUP
    if (( switching )); then
        echo "Activation failed. Restoring prior state." >&2
        rm -f -- "$work/next"
        switch_link "$old_current" "$current"
        switch_link "$old_previous" "$previous"
        if [[ -n $old_current ]]; then
            # A crash loop in the candidate may have exhausted systemd's start limit.
            systemctl reset-failed "$service" || echo "Unable to reset service failure counter." >&2
            if restart_and_verify; then
                echo "Previous release restored and verified." >&2
            else
                echo "Previous link restored but service health failed. Inspect the journal." >&2
            fi
        else
            systemctl stop "$service" || echo "Check service stop manually." >&2
            echo "No prior release. First activation withdrawn." >&2
        fi
        status=1
    fi
    if [[ -n $new_release ]]; then rm -rf -- "$new_release"; fi
    rm -rf -- "$work"
    exit "$status"
}

begin_release() {
    [[ $EUID == 0 ]] || fail "Run from the administrator-installed helper"
    [[ -d $releases && ! -L $releases ]] || fail "Prepare the releases directory first"
    exec 9>"$base/.deploy.lock"
    flock -n 9 || fail "Another deployment or rollback is running"
    old_current=$(read_release "$current")
    old_previous=$(read_release "$previous")
    work=$(mktemp -d "$base/.stage.XXXXXXXX")
    switching=0
    new_release=''
    trap finish EXIT
    trap 'exit 1' INT TERM HUP
}

activate() {
    local target=$1
    if [[ $target == "$old_current" ]]; then
        healthy || fail "Existing release is unhealthy"
        return 0
    fi
    switching=1
    switch_link "$target" "$current"
    restart_and_verify || fail "Restart or health check failed"
    switch_link "$old_current" "$previous"
    if [[ -n $new_release ]]; then
        printf '%s\n' "$checksum" > "$target/.verified"
    else
        touch "$target/.verified"
    fi
    switching=0 new_release=''
    echo "Active release: ${target##*/}"
}
