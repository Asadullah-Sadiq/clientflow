# ClientFlow requirements

## Problem and target users

Freelancers and independent service providers often keep client details across spreadsheets, messages, and notes. This makes records harder to find and keep current. ClientFlow gives them a single dashboard for maintaining client contact information and notes, with access tied to their own account.

## User stories and acceptance criteria

| # | User story | Acceptance criteria |
| --- | --- | --- |
| 1 | As a user, I want to register and sign in securely. | I can register with a name, valid email, and a password of at least 8 characters and at most 72 UTF-8 bytes. An existing email cannot be registered again. Correct credentials start MFA and incorrect credentials receive a generic error. |
| 2 | As a user, I want to enroll Google Authenticator and verify a code at every login. | The first password login shows a setup QR code. A valid six-digit code completes sign-in, including on later logins. Invalid, expired, or previously accepted codes are rejected and attempts are limited. |
| 3 | As a user, I want to add a client. | I can save a client with a required name and optional email, phone, and notes. The new record appears in my list. |
| 4 | As a user, I want to view my saved clients. | My records are still visible after refreshing. The dashboard shows up to 100 of my newest records and excludes other users' records. |
| 5 | As a user, I want to edit a client. | I can update a record I own, and the changes persist after refresh. Requests to edit another user's record are denied. |
| 6 | As a user, I want to delete a client. | The dashboard asks me to confirm deletion. A deleted record stays removed after refresh, and I cannot delete another user's record. |
| 7 | As a user, I want to sign out and protect my records. | Signing out revokes my server session, clears the session cookie, and returns me to login. The client API returns 401 for missing, expired, or otherwise invalid sessions and 403 when MFA is pending. |

## Functional requirements

- Provide registration, login, MFA setup and verification, and a client dashboard with a responsive list, add/edit form, delete confirmation, and sign-out action.
- Use Firestore as the only database. Store user accounts under `users/{userId}`, client records under `users/{userId}/clients/{clientId}`, and authentication challenges and sessions under `sessions/{sessionId}`. Derive the user ID from the SHA-256 hash of the normalized email and use an atomic document create to reject duplicate registrations. Use Firestore-generated client IDs.
- Issue a five-minute pending session after password verification. After MFA succeeds, atomically consume the pending session, record the accepted TOTP time step, and create a fresh eight-hour session. Restore the appropriate screen from server session state on refresh.
- Support listing, adding, editing, and deleting client records through the Express API. Derive the owner from the verified session for every client operation.

## Non-functional requirements

- **Passwords and sessions.** Hash passwords with bcrypt at cost factor 12. Sign JWTs with HS256 and use an HttpOnly, SameSite=Lax session cookie with Secure enabled in production. Verify the token's algorithm, issuer, audience, and expiry. Validate its session and user IDs and check the Firestore record for a matching user and stage and an unexpired session.
- **MFA.** Encrypt both pending and enrolled TOTP secrets before storage. Accept only the current 30-second step and reject previously accepted steps. Cap attempts at five per challenge and throttle per user across challenges. Rate-limit registration and login by IP.
- **Data protection.** Express uses the server-only Firebase Admin SDK. Firestore rules deny direct client reads and writes, and Express enforces session and ownership checks on every client request. Require the exact configured origin for POST, PATCH, and DELETE. Send `Cache-Control: no-store` on session and MFA responses. Keep passwords, password hashes, and raw MFA secrets out of responses and logs. Return the enrollment QR only during setup and keep it out of logs and browser storage.
- **Input validation.** Use strict Zod schemas and a 32 KB JSON body limit. Trim and lowercase emails before lookup. Require at least 8 characters at registration. Reject passwords exceeding 72 UTF-8 bytes at registration and login before bcrypt processing. Require a client name, enforce reasonable field lengths, validate optional email addresses when provided, and allow updates only to client fields. Accept only 20-character alphanumeric client IDs. Return 400 for invalid input, 409 for duplicate registration, and sanitized errors for unexpected failures. Use a generic 401 for invalid login credentials.
- **Configuration.** At startup, require the exact application origin and validate that the independent JWT signing and MFA encryption keys each decode to 32 bytes. Keep credentials and secret keys out of the repository. Reject emulator configuration in production.
- **Usability.** Show clear validation and error messages, prevent repeated submissions while requests are in progress, and preserve leading zeroes in MFA codes.
- **Testing.** Use in-memory Firestore mocks and test-only keys for Vitest and Supertest, and intercept API requests for local Playwright tests. The original plan called for emulator integration testing. Emulator coverage remains a separate evidence gap. Use disposable accounts and sample client data for manual checks.
- **Test coverage and evidence.** Verify registration and duplicate rejection, wrong passwords, pending-session restrictions, MFA enrollment and verification, invalid and expired codes, replay and attempt limits, client CRUD and persistence, two-account isolation, logout, expired sessions, wrong-origin requests, and the health endpoint. Record pass/fail results and the tested commit SHA in `docs/test-results.md` during testing. Run tests, frontend lint, and the frontend build in GitHub Actions on pull requests targeting `main` and pushes to `main`.

## Development milestones

| Phase | Branch | Completion criteria |
| --- | --- | --- |
| 1. Planning | `docs/planning` | Document scope, requirements, and seven stories with acceptance criteria for GitHub issues. |
| 2. Design | `docs/design` | Sketch the four screens, request flow, and Firestore document structure. |
| 3. Setup | `feature/setup` | Scaffold React and Express, connect Cloud Firestore and verify the health endpoint. The original plan used an emulator. |
| 4. Password authentication | `feature/auth` | Implement registration, password login, and pending sessions. Verify that pending sessions cannot access client routes. |
| 5. MFA | `feature/mfa` | Implement QR enrollment and TOTP verification. Verify attempt limits, replay prevention, and session rotation. |
| 6. Client management | `feature/clients` | Build the private CRUD API and dashboard. Verify persistence and owner isolation. |
| 7. Testing and CI | `feature/ci` | Run automated and manual checks, record results, and enable test, lint, and build checks in GitHub Actions. |

Each branch starts from updated `main`. Use small commits and a separate pull request linked to its issue. A fellow intern reviews the PR, and checks pass before merge. All Git commands are run manually in VS Code.

The later deployment and submission phases are recorded in the [AWS deployment guide](aws-deployment.md) and [final submission checklist](final-submission-checklist.md).
