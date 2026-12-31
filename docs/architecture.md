# ClientFlow architecture

This document describes the implemented application and its original design decisions. See the [requirements](requirements.md), [original wireframes](wireframes.md) and [AWS deployment guide](aws-deployment.md).

## Request flow

```mermaid
flowchart LR
User["User"] --> UI["React UI (Vite and React Router)"]
UI -->|"API requests and session cookie"| API["Express API (Node.js)"]
API -->|"JSON response"| UI
API -->|"Firebase Admin SDK"| DB[("Cloud Firestore")]
DB -->|"Data"| API
UI -.->|"Scan setup QR"| Auth["Authenticator app"]
Auth -.->|"User enters TOTP code"| UI
```

The Express API validates requests, manages password and TOTP authentication and sessions, and checks client-record ownership. The backend accesses Cloud Firestore through the Firebase Admin SDK using Application Default Credentials. ClientFlow uses custom authentication. Vite proxies `/api` in local development. In production, Nginx serves the built frontend over HTTPS and proxies `/api` to the loopback Express listener managed by systemd.

## Repository structure

```text
clientflow/
  README.md
  docs/
    requirements.md
    architecture.md
    wireframes.md
    test-results.md
    aws-deployment.md
    final-submission-checklist.md
  frontend/
    vite.config.js             (development proxy)
    src/
      App.jsx                  (routes and session state)
      api.js                   (shared request helper)
      index.css
      pages/                   (auth form, MFA, dashboard, status)
  backend/
    .env.example               (configuration names and safe examples)
    src/
      app.js                   (Express setup and routes)
      server.js                (start listener)
      db.js                    (Firestore initialization)
      routes/                  (auth.js, mfa.js, clients.js)
      middleware/              (auth.js, errors.js)
      utils/                   (session.js, totp.js)
    tests/                     (auth.test.js, mfa.test.js, clients.test.js)
  deploy/                      (Nginx, systemd, IAM, SSM and release scripts)
  firestore.rules
  .github/workflows/ci.yml      (checks and deployment)
```

## Firestore documents

| Path | Fields | Relationship |
| --- | --- | --- |
| `users/{userId}` | `name`, `email`, `passwordHash`, `mfaEnabled`, `mfaSecretEnc`, `lastTotpStep`, `mfaFailedAttempts`, `mfaWindowEndsAtMs`, `createdAt` | One account per normalized email. Its SHA-256 hash is the user document ID. The MFA failure counter applies across all challenges for this user. |
| `users/{userId}/clients/{clientId}` | `name`, optional `email`, `phone`, and `notes`, `createdAt`, `updatedAt` | Each document belongs to the parent user and has a Firestore-generated ID. |
| `sessions/{sessionId}` | `userId`, `stage` (enroll, verify, or full), `expiresAtMs`, `attempts`, `pendingSecretEnc` | A random session ID identifies the session. The stored user ID links it to its account. |

Initialize a new account with MFA disabled, a null encrypted secret, a last accepted TOTP step of -1, and both MFA throttle fields set to zero. An uninitialized challenge has zero attempts and a null pending secret. Store times as epoch milliseconds, with the exception of `lastTotpStep`, which is the accepted 30-second step number.

## REST API

| Method | Endpoint | Success | Expected failures |
| --- | --- | --- | --- |
| GET | `/api/health` | 200 if a harmless Firestore read succeeds | 503 if Firestore is unavailable |
| POST | `/api/auth/register` | 201 account created | 400 invalid input, 409 duplicate email, 429 rate limited |
| POST | `/api/auth/login` | 200 with `{stage}` (enroll or verify) | 400 invalid input, 401 invalid credentials, 429 rate limited |
| GET | `/api/auth/session` | 200 with `{stage}` for anonymous or pending sessions, or `{stage, user: {name, email}}` for a full session | |
| POST | `/api/auth/mfa/setup` | 200 with `{qrDataUrl}` for an enroll session | 401 invalid or expired session, 403 wrong stage, 409 enrollment already completed |
| POST | `/api/auth/mfa/verify` | 200 with `{stage: "full"}` | 400 malformed code, 401 invalid or expired session, 403 wrong stage or rejected code, 409 setup required or enrollment already completed, 429 attempts exhausted or rate limited |
| POST | `/api/auth/logout` | 204 after session revocation and cookie clearing | |
| GET | `/api/clients` | 200 with `{items}` | See client route rules below |
| POST | `/api/clients` | 201 with `{item}` | 400 invalid input |
| PATCH | `/api/clients/:id` | 200 with `{item}` containing the updated client | 400 invalid input or ID, 404 no matching owned client |
| DELETE | `/api/clients/:id` | 204 | 400 invalid ID, 404 no matching owned client |

All client routes require a full session. Missing, expired, revoked, or otherwise invalid sessions return 401. Pending sessions return 403. POST, PATCH, and DELETE require an exact match to the configured application origin or return 403. Cap JSON bodies at 32 KB (413 if exceeded). Use strict Zod schemas, a JSON 404 for unknown API routes, and a sanitized 500 for unexpected failures.

Each returned client includes its Firestore ID as `id`. Errors return a safe `{message}`. MFA errors that require a specific screen action also include a `code`, as listed below. Successful 204 responses have an empty body.

## Authentication and protected routes

1. **Register.** Validate name (2–100 characters), email (up to 254 characters), and password (at least 8 characters and at most 72 UTF-8 bytes). Both registration and login check the byte limit in React and Express before hashing or comparing passwords. Trim and lowercase the email. Hash the password with bcrypt at cost 12 and atomically create the user document at its email-derived ID. On success, go to Login.
2. **Login.** Normalize the email and compare the supplied password with the stored hash. Rate-limit registration and login by IP. Give the same credential error for unknown email and wrong password. On success, issue a five-minute session in the enroll stage for a new user or the verify stage for an enrolled user.
3. **Enroll.** For a valid enroll session, generate a TOTP secret with otplib and encrypt it with AES-256-GCM and a random 12-byte IV. Set the encrypted pending secret once in a Firestore transaction so repeated setup requests return a QR for the same secret. Return the QR data URL during setup. The user scans it with Google Authenticator.
4. **Verify.** Accept a six-digit string and check it against the current 30-second step using synchronized server time. In a Firestore transaction, read the pending session and user before any writes. Check stage, expiry, and the five-attempt limit. Reject steps at or below the last accepted step. For a rejected code, commit the attempt increment before responding. Throttle MFA per user across challenges. On success, enable MFA and store the encrypted secret if enrolling, record the accepted step, create a fresh eight-hour full session, and delete the pending session atomically. Set the new cookie after the transaction commits.
5. **Logout.** Revoke the existing Firestore session, clear its cookie with matching path and security options, and return 204. The browser returns to Login.

### MFA verification and throttling

- For enrollment, verify with the decrypted `pendingSecretEnc` from the challenge. If setup has not saved a secret, return 409 with `MFA_SETUP_REQUIRED` and load the QR first. In both setup and verification, check the user's current `mfaEnabled` inside the transaction. If an earlier challenge already completed enrollment, return 409 with `MFA_ALREADY_ENROLLED` and require a new password login. This prevents a stale challenge from replacing the saved secret.
- For a later login, verify with the decrypted `mfaSecretEnc` from the user document. Require an enrolled account and use the same replay check as enrollment.
- Allow up to five failed code submissions per challenge and five across the user's challenges within a five-minute window. Start the user window on the first failed code. In the verification transaction, check both counters before checking the code and increment both when a well-formed code is rejected. An expired user window starts fresh on the next failure. Successful verification clears the user counter and window. A new pending session leaves the user counter intact.
- Return 429 with `MFA_CHALLENGE_EXHAUSTED` when the current challenge reaches its limit, and 429 with `MFA_RATE_LIMITED` when only the user limit applies. If both limits apply, report the exhausted challenge first. A new challenge still observes the user limit. Malformed input and setup or stage errors do not consume code attempts.

Use a `cf_session` HttpOnly, SameSite=Lax cookie scoped to /. Enable Secure in production. The HS256 JWT carries the session ID, user ID, and stage. Express checks the algorithm, issuer, audience, expiry, and ID formats, then verifies that the stored session exists, is unexpired, and matches the user and stage. A React route guard uses the session endpoint to restore navigation on refresh. Express enforces authorization independently on every protected API request.

Use `Cache-Control: no-store` on session and MFA responses. Keep passwords, hashes, raw secrets, and QR data out of logs. Return neither raw secrets nor hashes, and keep QR data in screen memory only. At startup, validate the exact app origin and independently generated signing and MFA encryption keys, each 32 bytes when decoded. Keep secrets out of the repository and reject emulator settings in production.

## Frontend responsibilities

| Component | State and events |
| --- | --- |
| App | Load the session on navigation initialization. Show loading while it resolves. Route anonymous users to Login for protected screens, pending users to MFA, and full sessions to Clients. Keep Registration accessible to anonymous users. |
| AuthForm | Shares registration and login logic. `handleChange` updates fields and `handleSubmit` creates an account or starts an MFA challenge. |
| MFA | `loadQr` runs for enroll only. `handleTokenChange` keeps the code as text to preserve leading zeroes. `handleVerify` submits it and opens Clients on success. |
| Dashboard | `loadClients` fetches records for the responsive list. `openForm` opens add or edit mode. `handleSave` creates or updates a record and `handleDelete` sends the confirmed deletion. |
| SignOutButton | `handleLogout` ends the session and moves the app to the anonymous stage. |
| StatusPage | Shows whether the API and Firestore are reachable. |

The shared request helper sends same-origin cookies, serializes JSON bodies, handles 204 without parsing a body, and surfaces safe, readable errors. Disable repeat submissions while requests are in progress.

Keep the session stage in App. After successful login or verification, update it from the response before navigating. After a successful logout, clear the shared session and client data before opening Login. If an open dashboard receives 401 from a client request, clear the shared session and client data and return to Login. Handle network and server errors separately from session expiry.

## Client CRUD workflow

1. **List.** Query the verified user's client subcollection, newest by creation time first, with a limit of 100. Show the empty state if the list is empty.
2. **Add.** Validate the required name and optional email, phone, and notes. Apply field length limits and validate email when supplied. Create an auto-ID document with creation and update timestamps, then refresh the list.
3. **Edit.** Pre-fill the form. Validate the 20-character alphanumeric ID and a strict patch containing only editable fields. Update the owned document and its update timestamp, then refresh the list.
4. **Delete.** Ask for confirmation. Validate the ID and use a transaction to confirm the owned document exists before deleting it. Refresh the list on success.

All paths are derived from the verified session user ID. Record IDs alone grant no access, and requests cannot supply an owner ID.

A successful write completes the action before the list reloads. Close and reset the form after a successful save, or close the confirmation after a successful delete. Apply the returned item for add or edit, or remove the deleted item from the visible list, then reload. Keep the visible list at up to 100 records. If the reload fails, show that the change was saved and offer to retry loading the list only. Keep form values for correction or retry when the save itself fails.

## Testing

The original test plan called for Firestore emulator integration tests. The implemented Vitest and Supertest suites use in-memory Firestore mocks and test-only keys. Local Playwright tests use mocked API responses. The emulator remains an optional development mode for a separately configured `demo-` project. See the [automated testing guide](automated-testing.md) and [test results](test-results.md) for coverage and evidence gaps.

[GitHub Actions](../.github/workflows/ci.yml) runs backend tests, frontend lint and the production build for pull requests targeting `main` and pushes to `main`. A successful `main` push can deploy the same commit through S3 and Systems Manager.
