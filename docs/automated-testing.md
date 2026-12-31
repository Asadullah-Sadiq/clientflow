# Automated testing

This checklist maps to the tests in the repository. Each numbered item represents one test runner case, including each parameterized example. See [test results](test-results.md) for the dated run and [manual testing](manual-testing.md) for the remaining checks.

## Latest recorded results

| Environment | Check | Result |
| --- | --- | --- |
| Local Phase 8A run | Backend Vitest | 33/33 passed, including 19 authentication and production security, 11 MFA and 3 client tests |
| Local Phase 8A run | Playwright with mocked API responses | 3/3 passed |
| Local Phase 8A run | Total automated application tests | **36 passed** |
| Local Phase 8A run | Frontend ESLint and Vite production build | Both passed |
| GitHub-hosted CI | Backend tests, frontend lint and production build | Passed as reported by the project owner |

GitHub CI runs the backend suite, lint and build. Playwright was run locally. For the earlier test run and production deployment history, see [test results](test-results.md).

## Tools and commands

Use Node.js 24 and npm. From the repository root, install both dependency sets and run the same checks as CI.

```sh
npm ci --prefix backend
npm ci --prefix frontend
npm test --prefix backend
npm run lint --prefix frontend
npm run build --prefix frontend
```

- **Vitest** runs the backend suites. **Supertest** makes requests against the Express app. For individual case names, use `npm test --prefix backend -- --reporter=verbose`.
- **ESLint** checks frontend source and test files. **Vite** builds the production bundle in `frontend/dist/`. These checks do not exercise user interactions.
- **Playwright** runs three browser cases separately. Install Microsoft Edge, stop any running Vite server for this project, leave port 4179 free and run `npx playwright test --workers=1` from `frontend/`. [The configuration](../frontend/playwright.config.js) starts Vite at `http://127.0.0.1:4179`.

## How the tests stay isolated

All three backend suites replace `src/db.js` with in-memory document stores. Each suite resets its data between tests and supplies disposable keys. [Vitest configuration](../backend/vitest.config.js) disables automatic environment file loading. The production cookie case changes the environment flag while keeping the database mocked.

The authentication and MFA suites exercise session cookies. The client suite substitutes session lookup with test-only identities and stages. The browser tests intercept `/api/**` and supply fixed responses. No live database, service account, production secret or database cleanup is required.

The original design called for a Firestore emulator. The implemented suites use mocks, so real Firestore queries, transaction retries, persistent storage, access rules and health checks require separate evidence. In particular, the client mock ignores `orderBy` and `limit`. See the [manual checklist](manual-testing.md) for those checks.

## Registration, login and sessions

[auth.test.js](../backend/tests/auth.test.js) contains 19 cases.

| ID | Check |
| --- | --- |
| A01 | Submit concurrent registrations for the same trimmed, lowercase email. Expect one 201 and one 409, one SHA-256 email ID, a matching bcrypt hash at cost 12, no plaintext password and no session cookie. |
| A02 | Reject invalid fields, extra privileges and passwords under eight characters, including a seven-emoji password. |
| A03 | Register and sign in with exactly eight characters. |
| A04 | Accept 72 ASCII bytes and reject 73 at registration and login. |
| A05 | Repeat the byte boundary with 36 two-byte accented characters and an extra ASCII byte. |
| A06 | Repeat with 18 four-byte emoji and an extra ASCII byte. |
| A07 | Return the same 401 response for unknown email and incorrect password. A wrong password creates no session. |
| A08 | For a new account, issue only an `enroll` session. Check HS256 claims, five-minute lifetime, HttpOnly and SameSite=Lax cookie, server record, no-store response and blocked client access. |
| A09 | Repeat the pending-session checks for an enrolled account in `verify`. Client reads return 403 while pending and 401 without a cookie. |
| A10 | Reject tampered or expired JWTs, wrong issuer, audience or algorithm, invalid session IDs, inconsistent users or stages and expired server records. |
| A11 | Logout removes the session, clears the cookie and rejects replay. Repeating logout without a cookie still returns 204. |
| A12 | Reject missing or incorrect write origins with 403 and JSON over 32 KB with 413. |
| A13 | Check independent IP limits. Registration request six and login request eleven return 429 within the 15-minute windows. |
| A14 | Trust only loopback proxies in production and ignore forwarded headers outside production. |
| A15 | Apply registration and login limits per forwarded client IP in production. |
| A16 | Require the exact HTTPS Origin for production writes regardless of proxy headers. |
| A17 | Reject HTTP and non-canonical origins at production startup. |
| A18 | Set Secure, HttpOnly and SameSite=Lax on both creation and removal of the production cookie. |
| A19 | Reject missing, malformed or reused startup keys. |

## Google Authenticator MFA

[mfa.test.js](../backend/tests/mfa.test.js) contains 11 cases.

| ID | Check |
| --- | --- |
| M01 | Match a reference six-digit SHA-1 TOTP with a leading zero. |
| M02 | Register, enroll, verify, read the full session, log out and log in again. Reject repeat setup and code replay, then accept a fresh code. |
| M03 | Repeat setup in one challenge. Return the same QR only, keep the pending secret encrypted and reject a different document path or modified authentication tag. |
| M04 | Submit the same challenge concurrently. Only one request rotates it into an eight-hour full session. Check the encrypted enrolled secret, removed pending session, cookie flags, wrong-stage restrictions and expiry. |
| M05 | Reject missing sessions, verification before setup, malformed tokens and expired challenges. Malformed tokens consume no attempts. |
| M06 | Reject previous and next 30-second steps and an incorrect code. Increment both counters and retain pending status. |
| M07 | Exhaust a challenge on the fifth failure. A fresh challenge remains throttled for the rest of the account's five-minute window. Check Retry-After and recovery. |
| M08 | Count simultaneous failures across challenges without losing increments. |
| M09 | Allow only one of two verification sessions to use the same time step. |
| M10 | Simulate a failed transaction. Return a sanitized 500, set no full cookie and allow retry on the unconsumed challenge. |
| M11 | Race two enrollments. Reject the losing verification and later stale setup without changing the winning secret. |

## Clients and ownership

[clients.test.js](../backend/tests/clients.test.js) contains three cases.

| ID | Check |
| --- | --- |
| C01 | Require a full session for GET, POST, PATCH and DELETE. Return 401 if absent and 403 for pending verification. |
| C02 | Reject missing or blank names, invalid email, injected owner or timestamp fields, invalid update/delete IDs and an empty patch with 400. |
| C03 | Create and list a trimmed record as Alice. Bob sees an empty list and gets 404 for editing or deleting Alice's record. Alice can update notes, retain the name, delete and confirm an empty list. |

## Browser interactions

[website.spec.js](../frontend/website.spec.js) contains three Playwright cases.

| ID | Check |
| --- | --- |
| B01 | Opening the dashboard anonymously redirects to login and shows the email field. |
| B02 | An empty dashboard shows its empty state. A whitespace-only name displays an error and sends no write request. |
| B03 | A simulated first list failure displays an error. Retrying loads the empty state. |

## GitHub Actions checklist

[ClientFlow CI](../.github/workflows/ci.yml) runs the `checks` job for pull requests targeting `main` and pushes to `main`.

1. Check out the repository with read-only contents permission and set up Node.js 24 on Ubuntu 22.04.
2. Run both `npm ci` commands using the separate lockfiles.
3. Run the backend tests with `NODE_ENV=test`, then frontend lint and the production build. A failed command fails the job.
4. Check the hosted run in **Actions** or the pull request's **Checks** tab. Record the run link, commit and outcome separately from local results.

Playwright runs separately. A successful `main` push can proceed to the deployment job for the same commit. That job validates the production archive and checks the public HTTPS frontend and read-only API health after SSM succeeds. These checks are separate from the 36 application tests. See the [AWS deployment guide](aws-deployment.md).
