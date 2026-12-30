# ClientFlow

ClientFlow is a private client-management app for freelancers and independent service providers. Users can register, sign in with a password and authenticator code, and add, view, edit, or delete their own client records.

## Technology

React, Vite, React Router and Tailwind CSS power the frontend. The backend uses Node.js and Express with Cloud Firestore via the Firebase Admin SDK. Authentication uses password hashing, session cookies and TOTP; Firebase Authentication is not used.

## Local setup

Prerequisites: Node.js 24 LTS and npm, a Firebase project with a default Firestore database, a service account with Firestore read/write access, and a TOTP authenticator app.

From the repository root, install dependencies with `npm ci --prefix backend` and `npm ci --prefix frontend`.

Copy `backend/.env.example` to `backend/.env` if it does not already exist. In PowerShell: `Copy-Item backend/.env.example backend/.env`.

In `backend/.env`, set `FIREBASE_PROJECT_ID` and `GOOGLE_APPLICATION_CREDENTIALS` to the project ID and the absolute path to the service-account JSON, respectively. Keep the key outside the repository. Leave `FIRESTORE_EMULATOR_HOST` blank for Cloud Firestore; the template defaults to port 5000 and `APP_ORIGIN=http://localhost:5173`.

Set `JWT_SECRET` and `MFA_ENC_KEY` to two independent 32-byte random values encoded as Base64. Generate each separately in a private terminal with `node -p "require('node:crypto').randomBytes(32).toString('base64')"`. Keep `MFA_ENC_KEY` stable across restarts so existing MFA secrets remain readable. Never commit the keys or `.env`.

Start the backend with `npm run dev --prefix backend` and, in a second terminal, start the frontend with `npm run dev --prefix frontend`. Open http://localhost:5173 to register or sign in. The status page is at http://localhost:5173/status and the API health check is at http://localhost:5173/api/health.

## Tests and checks

From the repository root, run backend tests with `npm test --prefix backend`, frontend lint with `npm run lint --prefix frontend`, and a production build with `npm run build --prefix frontend`.

For browser checks, change to `frontend` and run `npx playwright test --workers=1`. The Playwright configuration starts Vite and requires Microsoft Edge. These checks mock API responses; they do not test a live backend. Backend authentication tests use an in-memory Firestore mock.

## Continuous integration

[ClientFlow CI](.github/workflows/ci.yml) runs on pull requests targeting `main` and pushes to `main`. GitHub Actions uses Node.js 24 on Ubuntu and installs the backend and frontend separately with `npm ci` using their lockfiles.

The workflow runs the backend tests, frontend lint, and production build in order. A failed step fails the job. Open the **Checks** tab on a pull request or **Actions** in the repository to see the failing step and its logs.

Backend tests run with `NODE_ENV=test`, in-memory Firestore mocks, and disposable keys. CI requires no Firebase credentials or production secrets. The workflow ends after the build.

## Documentation

[Architecture](docs/architecture.md) | [Requirements](docs/requirements.md) | [Wireframes](docs/wireframes.md)
