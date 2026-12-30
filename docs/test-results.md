# ClientFlow test results

**2026-12-30 (UTC+05:00) · Local Windows run**

The final local runs passed **29 backend tests and 3 browser tests**. Frontend lint and the production build also passed. The browser suite required a retry. These results apply to the working directory tested locally.

## Environment

- Windows x64 10.0.26300, PowerShell, Node.js 24.11.1 and npm 11.6.2.
- Vitest 5.1.2, Supertest 7.3.2, ESLint 10.17.0, Vite 8.4.6 and Playwright 1.66.1 with Microsoft Edge.
- Existing local dependencies were used. Clean installs were not repeated as part of this run.
- Commit SHA unrecorded. No Git commands were run. This report cannot identify a specific hosted revision.

## Local execution

Case IDs correspond to the [automated testing checklist](automated-testing.md). The table counts the final run of each suite once.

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

- **Database coverage** — The [requirements](requirements.md) describe emulator checks. The current suites mock Firestore in memory. No emulator or live Cloud Firestore was contacted. Real transactions, persistence, direct-access rules and the health endpoint remain unverified.
- **Client queries** — The mock ignores ordering and limits. The newest-100 requirement needs manual case C10. The client suite also substitutes session lookup, so it does not exercise actual sign-in through a client write.
- **Browser scope** — Playwright checks anonymous redirection, blank-name validation and list retry with mocked responses. It does not verify a physical authenticator, connected client workflows or responsive layout. A running Vite instance can prevent this suite from starting.
- **Design references** — The planned folder structure in [architecture](architecture.md) mentions `ci-cd.yml` and `firebase.json`. The actual workflow is [ci.yml](../.github/workflows/ci.yml). There is no root `firebase.json` in this checkout.

## Evidence still pending

| Environment | Status | Evidence needed |
| --- | --- | --- |
| Manual testing | Pending | Observations and Pass or Fail for the 58 local cases in the [manual checklist](manual-testing.md). |
| GitHub-hosted CI | Unverified | A run link, commit SHA and job outcome for the relevant pull request or push to `main`. Only the workflow definition was reviewed here. Playwright is separate. |
| AWS | Unverified | A confirmed release and results for the six post-deployment cases W01–W06. No deployment or AWS smoke tests were performed during this review. |
