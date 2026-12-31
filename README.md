# ClientFlow

ClientFlow is a private client dashboard for freelancers and independent service providers. It keeps contact details and notes in one place and gives each signed-in user access to their own records. The React frontend and Express API are deployed on AWS EC2 and use Cloud Firestore.

**Live application** [https://3.27.47.227](https://3.27.47.227)

## Completed features

- Register with a name, email and password. Passwords must have at least 8 characters and fit in 72 UTF-8 bytes.
- Sign in with a password and Google Authenticator. The first sign-in shows a QR code. Later sign-ins ask for the current six-digit code.
- Add, view, edit and delete clients. Each record has a required name and optional email, phone and notes. The dashboard shows the 100 newest records for the signed-in user.
- Refresh the page to restore a valid session. Sign out to revoke it. Password login allows five minutes to complete MFA. Successful verification starts a fresh eight-hour session.
- Use the responsive dashboard on desktop and mobile, with validation and feedback for client changes.

## Technology stack

| Area | Tools and purpose |
| --- | --- |
| Frontend | JavaScript, React, Vite, React Router and Tailwind CSS for the responsive interface |
| Backend | Node.js 24, Express, Zod validation, Helmet and request rate limits |
| Database | Cloud Firestore only, accessed from Express through the Firebase Admin SDK |
| Authentication | Custom authentication with bcryptjs (cost 12), HS256 JWTs in HttpOnly cookies, Firestore sessions and six-digit TOTP codes. AES-256-GCM protects stored MFA secrets. |
| Testing and CI | Vitest, Supertest, Playwright, ESLint, Vite and GitHub Actions |

The browser talks to Express through `/api`. The backend determines ownership from the verified session. The app uses neither Firebase Authentication nor the browser Firebase SDK.

## Repository structure

```text
.github/workflows/ci.yml    GitHub Actions checks and deployment
backend/
  src/                      Express app, server, configuration and Firestore access
    middleware/             Session checks and error handling
    routes/                 Authentication, MFA and clients
    utils/                  Session and TOTP helpers
  tests/                    Isolated API tests
  .env.example              Local configuration template
frontend/
  src/                      React routes, API helper and shared UI
    pages/                  Registration, login, MFA, dashboard and status
  website.spec.js           Browser tests with mocked API responses
  playwright.config.js      Local Edge and Vite test settings
deploy/                     Nginx, systemd, packaging and release scripts
docs/                       Requirements, design, testing and deployment
firestore.rules             Deny-all policy for direct client access
```

## Run locally

### 1. Install prerequisites and dependencies

Use Node.js 24 and npm. For a working Cloud Firestore connection, have a Firebase project with a default Firestore database and a service account with the required Firestore read/write permissions. Use Google Authenticator for sign-in. The optional browser tests require Microsoft Edge.

Run these commands from the repository root. Each application has its own package manifest and lockfile.

```sh
npm ci --prefix backend
npm ci --prefix frontend
```

### 2. Configure Firebase and backend settings

Keep the service account JSON outside the repository. The Admin SDK uses Application Default Credentials through `GOOGLE_APPLICATION_CREDENTIALS`. The [Firestore rules file](firestore.rules) denies direct client reads and writes. Its presence here does not confirm that the policy is active in Firebase.

Copy [the template](backend/.env.example) to `backend/.env` only if the file is missing. In PowerShell, run the following from the root.

```powershell
if (-not (Test-Path backend/.env)) { Copy-Item backend/.env.example backend/.env }
```

Replace the placeholders in `backend/.env` locally.

```dotenv
PORT=5000
NODE_ENV=development
APP_ORIGIN=http://localhost:5173
FIREBASE_PROJECT_ID=<your-project-id>
GOOGLE_APPLICATION_CREDENTIALS="C:/path/outside-repository/service-account.json"
FIRESTORE_EMULATOR_HOST=
JWT_SECRET=<independent-base64-signing-key>
MFA_ENC_KEY=<independent-base64-encryption-key>
```

- Use the exact frontend origin without a trailing slash. Leave `FIRESTORE_EMULATOR_HOST` empty for Cloud Firestore.
- Generate each key separately by running the command below twice in a private terminal. Use one result per key, including any trailing `=`. Each must decode to 32 random bytes.
- Keep `MFA_ENC_KEY` stable so existing enrollments remain readable. Keep keys, JSON credentials and `.env` out of the frontend, screenshots and version control.

```sh
node -p "require('node:crypto').randomBytes(32).toString('base64')"
```

### 3. Start both servers

From the repository root, run `npm run dev --prefix backend` in one terminal and `npm run dev --prefix frontend` in another. Restart the backend after changing its environment.

Open [ClientFlow](http://localhost:5173) and register. Sign in, scan the QR code in Google Authenticator and enter the current code. Add a sample client to try the dashboard.

Vite forwards `/api` to `127.0.0.1:5000`. If the connection fails, check the backend terminal and [status page](http://localhost:5173/status). The [health endpoint](http://localhost:5173/api/health) performs a read-only check. HTTP 200 means Firestore responded successfully. HTTP 503 means Express responded but Firestore is unavailable or unconfigured.

## Testing

After installing dependencies, run the following from the root. Backend tests use in-memory Firestore mocks and disposable keys. The automated suite runs without a configured Firestore emulator or Firebase credentials.

```sh
npm test --prefix backend
npm run lint --prefix frontend
npm run build --prefix frontend
```

For the separate browser suite, run `npx playwright test --workers=1` from `frontend/` with port 4179 free. Playwright starts Vite and intercepts API requests. See the [automated checklist](docs/automated-testing.md), [manual checklist](docs/manual-testing.md) and [execution results](docs/test-results.md).

## Git workflow and continuous integration

The developer performs all Git operations manually in VS Code in a single repository. Each phase starts from updated `main` on a dedicated branch, such as `docs/design`, `feature/clients` or `feature/ci`. Keep commits small, link each pull request to its issue and obtain peer review and passing checks before merging. The [requirements](docs/requirements.md) list the phase branches.

[ClientFlow CI](.github/workflows/ci.yml) runs on pull requests targeting `main` and pushes to `main`. The `checks` job uses Ubuntu 22.04 and Node.js 24, installs both lockfiles with `npm ci`, then runs backend tests, frontend lint and the production build. A failed step fails the job. Playwright runs separately. Check **Actions** or the pull request's **Checks** tab for hosted results.

## AWS continuous deployment

A pull request runs CI during review. Merging it updates `main`, which triggers a push workflow. Once CI passes for that commit, the deployment job checks that the commit is still the tip of `main` before dispatch. An Ubuntu 24.04 x64 runner builds the frontend and packages the backend production dependencies. GitHub Actions uses a restricted IAM user's access keys from repository secrets. The workflow uploads a private S3 artifact, runs `ClientFlow-Deploy` through Systems Manager and checks the public HTTPS site and API.

The project owner confirmed that GitHub-hosted CI passed and AWS deployment succeeded after a retry. The [test results](docs/test-results.md) record the initial deployment issues and the evidence still to capture. See the [AWS deployment guide](docs/aws-deployment.md) for configuration, key rotation and rollback.

## AI Tools Used

| Tool | Contribution |
| --- | --- |
| ChatGPT | Helped plan the project and architecture, break work into phases, outline the Git workflow and troubleshoot issues. |
| OpenAI Codex | Implemented and reviewed repository changes, debugged code, wrote and ran automated tests, configured GitHub Actions CI/CD and prepared documentation. |
| SkyDive | Assisted with client management implementation and testing when Codex was unavailable. |

The project owner handled Git operations in VS Code, configured Firebase and AWS, reviewed changes and performed production manual testing.

## Documentation

- [Requirements and user stories](docs/requirements.md)
- [Architecture, data model and API](docs/architecture.md)
- [Wireframes](docs/wireframes.md)
- [Automated testing](docs/automated-testing.md)
- [Manual testing and AWS smoke tests](docs/manual-testing.md)
- [Test results and limitations](docs/test-results.md)
- [AWS deployment guide](docs/aws-deployment.md)
- [Final submission checklist](docs/final-submission-checklist.md)
