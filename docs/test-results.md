# ClientFlow test results

## Latest recorded results

| Environment | Result | Evidence |
| --- | --- | --- |
| Local Phase 8A | Vitest 33/33 and Playwright 3/3 passed, for 36 application tests. Frontend lint and production build passed. | Phase 8A regression run and [automated testing checklist](automated-testing.md) |
| GitHub-hosted CI | Backend test, frontend lint and production build checks passed. | Confirmed by the project owner |
| AWS continuous deployment | The deployment retry succeeded and ClientFlow went live on EC2. | Confirmed by the project owner |
| Public HTTPS spot check | The homepage and `/api/health` returned HTTP 200. The API reported `status`, `backend` and `firestore` as `ok`. | Read-only HTTPS requests during Phase 9A |
| Production manual testing | The project owner completed production testing. | [Manual testing record](manual-testing.md) lists the cases that still need an individual result. |

The hosted run URL, deployed commit SHA and deployment timestamp were unspecified.

## Production incident history

| Issue | Outcome |
| --- | --- |
| Firebase credential path | The initial deployment used a Windows path for `GOOGLE_APPLICATION_CREDENTIALS`. Ubuntu could not use that path to load the service account JSON. The setting was corrected to the absolute Linux path of the JSON on EC2. The server layout uses `/etc/clientflow/firebase-service-account.json`. The deployment retry succeeded. |
| Production origin | The project owner reported an origin issue and confirmed its resolution. The exact change and error details were unspecified. The expected production origin is `https://3.27.47.227` without a trailing slash. |

## Earlier local run

**2026-12-30 (UTC+05:00) · Local Windows run**

The final local runs passed **29 backend tests and 3 browser tests**. Frontend lint and the production build also passed. The browser suite required a retry. These results apply to the working directory tested locally.

## Environment

- Windows x64 10.0.26300, PowerShell, Node.js 24.11.1 and npm 11.6.2.
- Vitest 5.1.2, Supertest 7.3.2, ESLint 10.17.0, Vite 8.4.6 and Playwright 1.66.1 with Microsoft Edge.
- Existing local dependencies were used. Clean installs were not repeated as part of this run.
- Commit SHA unrecorded. No Git commands were run. This report cannot identify a specific hosted revision.

## Local execution

The table counts the final run of each suite once. Authentication IDs refer to the checklist before the Phase 8A cases were added.

| Check | Passed | Failed | Evidence |
| --- | ---: | ---: | --- |
| Registration, login, hashing, JWTs and sessions (A01–A15) | 15 | 0 | `auth.test.js` |
| Enrollment, verification, replay, throttling and rotation (M01–M11) | 11 | 0 | `mfa.test.js` |
| Client CRUD, validation and ownership (C01–C03) | 3 | 0 | `clients.test.js` |
| Edge browser interactions (B01–B03) | 3 | 0 | `website.spec.js`, one worker, 14.6 seconds |
| **Total test cases** | **32** | **0** | **29 Vitest and 3 Playwright** |

Commands executed from the repository root in PowerShell were as follows.

| Command | Result |
| --- | --- |
| `npm.cmd test --prefix backend -- --reporter=verbose` | Pass. All three test files passed in 46.75 seconds. |
| `npm.cmd run lint --prefix frontend` | Pass. ESLint exited with code 0 and reported no diagnostics. |
| `npm.cmd run build --prefix frontend` | Pass. Vite transformed 29 modules and built the production bundle in 1.45 seconds. |

The browser commands ran from `frontend/`. Each used a fresh temporary output directory.

```powershell
npx.cmd --no-install playwright test --workers=1 --output="$env:TEMP\clientflow-playwright-$([guid]::NewGuid())"
npx.cmd --no-install playwright test --workers=1 --reporter=list --output="$env:TEMP\clientflow-playwright-$([guid]::NewGuid())"
```

### Browser run history

1. The first command reported **three failures** in the sandbox. Edge closed during launch before the page assertions ran.
2. The second command ran outside the sandbox. The first run's Vite process still held port 4179, so the server failed to start and no tests ran.
3. After stopping only that test server, the second command ran again outside the sandbox. All three cases passed with exit code 0. No application or test code changed between attempts.

## Known issues and limits of the evidence

- **Database coverage** — The original plan called for emulator checks. The automated application suites mock Firestore in memory. Emulator integration, real transactions and direct-access rules need separate evidence.
- **Client queries** — The mock ignores ordering and limits. The newest-100 requirement needs manual case C10. The client suite also substitutes session lookup, so it does not exercise actual sign-in through a client write.
- **Browser scope** — Playwright checks anonymous redirection, blank-name validation and list retry with mocked responses. It does not verify a physical authenticator, connected client workflows or responsive layout. A running Vite instance can prevent this suite from starting.

## Evidence still pending

| Environment | Status | Evidence needed |
| --- | --- | --- |
| Manual testing | Completion reported | Record individual observations, environment and build for the cases listed in the [manual checklist](manual-testing.md). |
| GitHub-hosted CI and CD | Success reported | Attach the matching Actions run URL and commit SHA. |
| AWS production follow-up | Deployment success reported | Capture the release timestamp and the six production smoke test outcomes by case ID. |
