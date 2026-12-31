# ClientFlow final submission checklist

**Live application** [https://3.27.47.227](https://3.27.47.227)

## Implemented application

- [x] Registration and password sign-in with server-side validation and bcrypt password hashing.
- [x] Google Authenticator enrollment and TOTP verification, including replay protection and attempt limits.
- [x] Firestore-backed sessions with protected routes, expiry and logout. Production session cookies use Secure, HttpOnly and SameSite=Lax.
- [x] Create, list, edit and delete owned client records in a responsive dashboard. The API derives ownership from the verified session.
- [x] Status page and read-only API health endpoint. Cloud Firestore is accessed by the Express backend through the Admin SDK.

See the [requirements](requirements.md), [architecture](architecture.md) and [local setup](../README.md#run-locally).

## Testing and deployment evidence

- [x] Latest recorded local run passed 33 Vitest and 3 Playwright application tests, for 36 total. Frontend lint and the production build also passed. [Automated results](automated-testing.md#latest-recorded-results)
- [x] The project owner confirmed completion of production manual testing. Individual cases still need recorded observations. [Manual testing record](manual-testing.md)
- [x] GitHub Actions runs CI for pull requests to `main` and pushes to `main`. Successful CI for an eligible push gates deployment of the same commit through private S3 and Systems Manager. The project owner reported that hosted CI passed. [Workflow](../.github/workflows/ci.yml)
- [x] The project owner confirmed successful AWS EC2 deployment after a retry. The Phase 9A HTTPS check returned 200 for the homepage and API health, and the health response reported Express and Firestore as healthy. [Deployment guide](aws-deployment.md) · [Test results and incident history](test-results.md)

## AI tools used

- [x] **ChatGPT** supported planning, architecture guidance, phase instructions, Git workflow guidance and troubleshooting.
- [x] **OpenAI Codex** implemented and reviewed repository changes, debugged code, wrote and ran automated tests, configured CI/CD and prepared documentation.
- [x] **SkyDive** assisted with client management implementation and testing when Codex was unavailable.

The project owner handled Git operations, Firebase and AWS configuration, reviews and manual testing. [README attribution](../README.md#ai-tools-used)

## Remaining submission evidence

- [ ] Attach the GitHub Actions run URL, deployed commit SHA and deployment timestamp.
- [ ] Record manual observations by case ID, including W01–W06 on production. Include the date, environment and build. The public HTTPS spot check supplies partial evidence for W01 and W02.
- [ ] Document separate evidence for real Firestore query behavior, persistence and direct-access rules if required for submission. The automated suites use mocks. Emulator integration was part of the original plan.
