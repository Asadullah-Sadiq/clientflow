#!/usr/bin/env bash
set -euo pipefail

fail() {
    echo "ClientFlow deploy: $*" >&2
    exit 1
}

[[ ${GITHUB_EVENT_NAME:-} == push && ${GITHUB_REF:-} == refs/heads/main ]] ||
    fail "Deployment requires a push to main."
[[ ${GITHUB_SHA:-} =~ ^[0-9a-f]{40}$ ]] || fail "Invalid commit SHA."

: "${GITHUB_REPOSITORY:?Missing repository}" "${GH_TOKEN:?Missing GitHub token}"
: "${AWS_ACCESS_KEY_ID:?Missing AWS access key}" "${AWS_SECRET_ACCESS_KEY:?Missing AWS secret key}"
: "${AWS_REGION:?Missing AWS region}" "${EC2_INSTANCE_ID:?Missing instance ID}"
: "${S3_DEPLOY_BUCKET:?Missing release bucket}" "${SSM_DEPLOY_DOCUMENT:?Missing SSM document}"
: "${PRODUCTION_URL:?Missing production URL}" "${RUNNER_TEMP:?Missing runner temporary directory}"
[[ $PRODUCTION_URL =~ ^https://[A-Za-z0-9.-]+$ ]] || fail "Set PRODUCTION_URL to the public HTTPS origin."

check_main() {
    local main_sha
    main_sha=$(gh api "repos/$GITHUB_REPOSITORY/git/ref/heads/main" --jq '.object.sha')
    if [[ $main_sha != "$GITHUB_SHA" ]]; then
        echo "Skipping this commit because main has advanced."
        exit 0
    fi
}

check_main
archive=$RUNNER_TEMP/clientflow.tar.gz
checksum=$(<"$RUNNER_TEMP/clientflow.sha256")
[[ $checksum =~ ^[0-9a-f]{64}$ ]] || fail "Invalid release checksum."
printf '%s  %s\n' "$checksum" "$archive" | sha256sum --check --status ||
    fail "Local artifact checksum mismatch."

work=$(mktemp -d "$RUNNER_TEMP/clientflow-deploy.XXXXXXXX")
trap 'rm -rf -- "$work"' EXIT
key=releases/$GITHUB_SHA.tar.gz
if ! aws s3api put-object --bucket "$S3_DEPLOY_BUCKET" --key "$key" \
    --body "$archive" --if-none-match '*' >/dev/null 2>"$work/aws-error"; then
    if grep -q '(PreconditionFailed)' "$work/aws-error"; then
        # EC2 checks the existing object's bytes against this run's checksum.
        echo "Release key already exists. EC2 will verify its checksum before activation."
    else
        cat "$work/aws-error" >&2
        fail "Could not upload the release."
    fi
fi

check_main
command_id=$(aws ssm send-command --document-name "$SSM_DEPLOY_DOCUMENT" \
    --instance-ids "$EC2_INSTANCE_ID" --timeout-seconds 120 \
    --parameters "Commit=$GITHUB_SHA,Checksum=$checksum" \
    --query 'Command.CommandId' --output text)
[[ $command_id =~ ^[0-9a-f-]{36}$ ]] || fail "SSM did not return a valid command ID."
echo "SSM command $command_id for $GITHUB_SHA"

deadline=$((SECONDS + 1140))
while :; do
    if status=$(aws ssm get-command-invocation --command-id "$command_id" \
        --instance-id "$EC2_INSTANCE_ID" --query Status --output text 2>"$work/aws-error"); then
        case "$status" in
            Success) break ;;
            Pending|InProgress|Delayed|Cancelling) ;;
            *) fail "SSM command $command_id ended with status $status." ;;
        esac
    elif ! grep -q '(InvocationDoesNotExist)' "$work/aws-error"; then
        cat "$work/aws-error" >&2
        fail "Could not read SSM command $command_id."
    fi
    (( SECONDS < deadline )) || fail "Timed out waiting for SSM command $command_id. Check its status in AWS."
    sleep 10
done

check_public() {
    local status
    status=$(curl -fsS --proto '=https' --connect-timeout 5 --max-time 15 \
        -o "$work/index" -w '%{http_code}' "$PRODUCTION_URL/") || return 1
    [[ $status == 200 ]] && cmp -s "$work/index" frontend/dist/index.html || return 1
    status=$(curl -fsS --proto '=https' --connect-timeout 5 --max-time 15 \
        -o "$work/health" -w '%{http_code}' "$PRODUCTION_URL/api/health") || return 1
    [[ $status == 200 ]] || return 1
    python3 -I -c 'import json, sys
health = json.load(sys.stdin)
sys.exit(0 if all(health.get(key) == "ok" for key in ("status", "backend", "firestore")) else 1)
' < "$work/health"
}

for delay in 0 2 5 10; do
    sleep "$delay"
    if check_public; then
        echo "Release $GITHUB_SHA passed public HTTPS and Firestore health checks."
        exit 0
    fi
done
fail "Public checks failed after SSM command $command_id succeeded."
