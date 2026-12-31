# AWS deployment

ClientFlow runs on Ubuntu 24.04 EC2 in Sydney (`ap-southeast-2`). Nginx serves the React build over HTTPS and proxies `/api` to Express on loopback port 5000. The `clientflow.service` systemd unit runs Express as the `clientflow` user. Firestore remains the database.

The project owner confirmed that ClientFlow is live at [https://3.27.47.227](https://3.27.47.227) after a successful GitHub Actions deployment retry. The [test results](test-results.md#production-incident-history) record the initial Firebase path failure and the reported production origin resolution.

## Production configuration

| Component | Configuration |
| --- | --- |
| EC2 | t3.micro, Ubuntu 24.04, Sydney. Node.js 24.24.0 at `/usr/local/bin/node`. |
| Nginx and HTTPS | Serves the React build from `/opt/clientflow/current/frontend/dist`, proxies `/api` to `127.0.0.1:5000` and overwrites forwarded headers. Let's Encrypt serves HTTPS. HTTP redirects to HTTPS except for the ACME challenge under `/var/www/html`. The owner previously reported a passing renewal simulation. |
| systemd | `clientflow.service` runs as the non-root `clientflow` user and loads `/etc/clientflow/backend.env`. Production uses the exact HTTPS origin and Secure session cookies. |
| S3 | Private bucket `clientflow-releases-20261231` stores commit-addressed artifacts with lifecycle cleanup. |
| IAM and SSM | The restricted GitHub IAM user uploads artifacts and invokes `ClientFlow-Deploy`. The attached `ClientFlowEC2Role` lets the managed instance communicate with SSM and download releases. The helper runs from `/usr/local/lib/clientflow/`. |
| GitHub Actions | CI checks gate the deploy job for the same push to `main`, including a push created by a pull request merge. |

## Repository configuration

The original plan used GitHub OIDC. The project owner reported that OIDC was unavailable in the current AWS Free Plan setup, so this workflow uses a dedicated restricted IAM user instead.

| GitHub repository secrets | Purpose |
| --- | --- |
| `AWS_ACCESS_KEY_ID` | Deployment user access key ID |
| `AWS_SECRET_ACCESS_KEY` | Matching deployment user secret key |

| GitHub repository variables | Value |
| --- | --- |
| `AWS_REGION` | `ap-southeast-2` |
| `EC2_INSTANCE_ID` | ID of the production EC2 instance |
| `S3_DEPLOY_BUCKET` | `clientflow-releases-20261231` |
| `SSM_DEPLOY_DOCUMENT` | `ClientFlow-Deploy` |
| `PRODUCTION_URL` | `https://3.27.47.227` |

Use the [restricted permissions template](../deploy/aws/github-deploy-policy.json) for the IAM user. It allows writes to the release prefix, invocation of the named document on the designated instance, and status polling in Sydney. The [OIDC trust template](../deploy/aws/github-trust-policy.json) remains a reference for the original plan. EC2 uses its instance role to read S3. Keep the Firebase service account, JWT key and existing MFA encryption key in the protected server configuration under `/etc/clientflow`.

## Workflow

1. Pull requests and pushes to `main` run the existing backend tests, frontend lint and production build. Only a push to `main` can start the dependent deployment job after those checks pass.
2. The Ubuntu 24.04 x64 job checks out the exact commit and uses Node.js 24. It builds React and installs the backend production dependencies from its lockfile. The archive includes the frontend build, backend source, backend manifests and regular runtime dependency files. It excludes tests and symbolic links. The same extractor used on EC2 validates the archive before the runner calculates SHA-256.
3. Production jobs queue without canceling an active deploy. The job confirms its SHA is still the tip of `main` before upload and before dispatch. Review changes to the workflow and deploy scripts before merging to `main`.
4. S3 receives the release at `releases/<commit-sha>.tar.gz` with a conditional write. If the object already exists, it stays in place. EC2 can reuse an already verified local release with the same digest, or download and verify the S3 object. A different digest prevents activation. For a build that produced different bytes, investigate the discrepancy and use a new reviewed commit. [Amazon S3 conditional writes](https://docs.aws.amazon.com/AmazonS3/latest/userguide/conditional-writes.html)
5. The runner sends the commit and digest to the restricted SSM document and polls the instance invocation. EC2 locks release changes, restarts systemd and verifies Express, Firestore and local Nginx over HTTPS. On activation failure it attempts to restore the previous release. On success, the runner checks the public HTTPS homepage against the built HTML and verifies all three API health fields. [GitHub Actions concurrency](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax#concurrency)

## Deployment verification and recovery

- The project owner reported successful CI and CD after the retry and completed production manual testing. The workflow gates success on SSM completion, the public HTTPS frontend and the Firestore-backed health response.
- The Phase 9A public HTTPS check returned HTTP 200 for both the homepage and [API health](https://3.27.47.227/api/health). The health response reported the backend and Firestore as healthy.
- To complete the submission evidence, capture the Actions run URL and deployed commit SHA, and record the six smoke checks by case ID. See the [final submission checklist](final-submission-checklist.md) and [manual testing record](manual-testing.md).
- If a job fails or is canceled after SSM dispatch, check its command ID in Systems Manager before retrying. SSM can continue after the runner stops. The instance lock serializes helper operations, and the freshness check applies at dispatch time. A newer commit can arrive while an earlier deployment is already running.
- A public check failure after SSM succeeds marks the workflow failed. Inspect the certificate, routing and service status first. If a release rollback is needed, an administrator can run `sudo /usr/local/lib/clientflow/rollback.sh` on EC2 and verify the public site and API. Rollback requires a previously verified release.

## Rotate or revoke the access keys

1. For planned rotation, wait for active deployments to finish. Create a replacement key for the same restricted IAM user and update both GitHub secrets together before the next push. Confirm the replacement during an approved deployment and then deactivate and delete the retired key in IAM.
2. For suspected exposure, deactivate the affected key immediately in IAM. Review AWS activity for the user, replace both GitHub secrets and delete the compromised key after containment. Revoking the key prevents future authenticated requests using it. Check Systems Manager separately for commands that were already accepted.
3. To retire the deployment user, deactivate and remove its keys and remove the GitHub secret entries. Key maintenance is separate from keeping the production MFA encryption key stable.
