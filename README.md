# ClientFlow

ClientFlow is a small web app for freelancers and independent service providers who need one private place to manage client contact details and notes. It replaces scattered spreadsheets and notes with a dashboard that saves changes and keeps each account's records separate.

## Objectives

- Let users create an account and sign in with a password and a six-digit Google Authenticator code.
- Make it easy to add, view, edit, and delete client records.
- Demonstrate secure access, data persistence, and a tested development workflow during the internship demo.

## Technology stack

| Layer | Tools |
| --- | --- |
| Frontend | JavaScript, React, Vite, React Router, Tailwind CSS |
| Backend | JavaScript, Node.js 24 LTS, Express 5 |
| Database | Cloud Firestore, accessed by Express through the Firebase Admin SDK |
| Authentication | Custom Express authentication using bcrypt password hashing, JWT session cookies, and Google Authenticator TOTP |
| Testing | Vitest, Supertest, Firestore emulator (Java JDK 25+), GitHub Actions for tests, lint, and build |

## Scope

The app has four screens for registration, login, MFA setup or verification, and client management. Each client record has a required name and optional email, phone, and notes. Users can sign out from the dashboard. Firebase is used only for Firestore, so the app uses neither Firebase Authentication nor the browser Firebase SDK.

Projects, payments, admin panels, user roles, Redux, AI features, microservices, password reset, and MFA recovery are outside the assignment scope. Implementation ends with testing and GitHub Actions checks. Deployment is handled separately.

See the [project requirements](docs/requirements.md) for the seven user stories, acceptance criteria, and development milestones.
