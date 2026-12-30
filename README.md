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

## Local setup

The current scaffold shows the connection status of Express and Cloud Firestore. Use Node.js 24 LTS and npm. From the repository root, install the dependencies once per checkout.

```powershell
npm ci --prefix backend
npm ci --prefix frontend
```

### Configure the backend

1. Keep your service account JSON key in a private folder outside the repository. The service account needs permission to read documents in the project's default Firestore database.
2. Create `backend/.env` from [the backend template](backend/.env.example) if it does not already exist. In PowerShell, run the following from the repository root.

   ```powershell
   if (!(Test-Path backend/.env)) { Copy-Item backend/.env.example backend/.env }
   ```

3. Set the following values in `backend/.env`. Get the project ID from Firebase Console → Project settings → General. Replace the example path with the absolute path to your local key. Forward slashes work on Windows, and quotes support paths with spaces.

   ```dotenv
   FIREBASE_PROJECT_ID=your-firebase-project-id
   GOOGLE_APPLICATION_CREDENTIALS="C:/Users/YourName/Private/clientflow-key.json"
   FIRESTORE_EMULATOR_HOST=
   ```

4. Keep the emulator host blank for a cloud check. Ensure the terminal has no conflicting environment overrides. The backend uses Application Default Credentials to load the key from the path. Keep all private settings in the backend. Restart Express after changing them.

### Run and verify

Open two terminals at the repository root. Start Express in the first terminal.

```powershell
npm run dev --prefix backend
```

Start Vite in the second terminal.

```powershell
npm run dev --prefix frontend
```

Open [ClientFlow](http://localhost:5173). The page checks once when it loads. Select **Check again** to refresh both statuses. Each check requests a single document at `_health/connectivity`. A successful read counts even if the document is missing. The check never creates or changes documents.

Open [the direct API](http://127.0.0.1:5000/api/health) or [the Vite proxy](http://localhost:5173/api/health) to inspect the response.

| Result | Meaning |
| --- | --- |
| 200, both services connected | Express completed a Firestore read. |
| 503, Firestore not configured | Check the project ID and credential path in `backend/.env`, then restart Express. |
| 503, Firestore disconnected | Check the key path, project ID, default database, read permission, and network. The read may have timed out. |
| Backend disconnected, Firestore unknown | Verify Express is running on port 5000 and Vite on port 5173. |

### Local checks

```powershell
npm run lint --prefix frontend
npm run build --prefix frontend
```

Keep automated database tests isolated with `NODE_ENV=test`, the local Firestore emulator, and the `demo-clientflow` project. The cloud setup above is for manual verification.
