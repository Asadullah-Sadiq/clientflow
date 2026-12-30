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

Registration requires at least 8 characters. Both registration and login reject passwords longer than 72 UTF-8 bytes. Accented letters and emoji can use multiple bytes per character.

The local [Firestore rules](firestore.rules) deny direct client reads and writes across all collections. Express uses the Admin SDK and checks access on the server. The local file alone does not change the rules in Cloud Firestore.

Phase 5 supports registration, password login, Google Authenticator enrollment and verification, and a temporary protected dashboard. Use Node.js 24 LTS and npm. From the repository root, install the dependencies once per checkout.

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

4. Keep the emulator host blank for a cloud check. Ensure the terminal has no conflicting environment overrides. The backend uses Application Default Credentials to load the key from the path. Registration creates user documents, login creates session documents, and logout deletes sessions. The backend needs permission for those operations.
5. Set `APP_ORIGIN=http://localhost:5173` and supply independent values for `JWT_SECRET` and `MFA_ENC_KEY` in `backend/.env`. Each must be 32 random bytes encoded as Base64. Generate each value separately in a private terminal using `node -p "require('node:crypto').randomBytes(32).toString('base64')"`. Store each value only in the backend environment. Both are validated at startup. Restart Express after changing them.

Keep the existing `MFA_ENC_KEY` stable across restarts. Enrolled users need the same key to verify their codes. The server needs permission to update user documents and to read, create, update, and delete session documents in transactions.

### Run and verify

Open two terminals at the repository root. Start Express in the first terminal.

```powershell
npm run dev --prefix backend
```

Start Vite in the second terminal.

```powershell
npm run dev --prefix frontend
```

Open [ClientFlow](http://localhost:5173) to sign in or register. The [connection status page](http://localhost:5173/status) checks once when it loads. Select **Check again** to refresh both statuses. Each check requests a single document at `_health/connectivity`. A successful read counts even if the document is missing. The check never creates or changes documents.

Open [the direct API](http://127.0.0.1:5000/api/health) or [the Vite proxy](http://localhost:5173/api/health) to inspect the response.

| Result | Meaning |
| --- | --- |
| 200, both services connected | Express completed a Firestore read. |
| 503, Firestore not configured | Check the project ID and credential path in `backend/.env`, then restart Express. |
| 503, Firestore disconnected | Check the key path, project ID, default database, read permission, and network. The read may have timed out. |
| Backend disconnected, Firestore unknown | Verify Express is running on port 5000 and Vite on port 5173. |

### Check Google Authenticator

1. Use a disposable account. Register and sign in within the same browser. Password login starts a five-minute challenge.
2. In Google Authenticator, tap **+** and scan the QR code. Keep the QR private. Enter the current six digits, including any leading zero.
3. Confirm the dashboard opens, refresh it, and sign out. Opening `/dashboard` while signed out should lead back to Login.
4. Sign in again. An enrolled account goes directly to the code form. Wait for a fresh code if the previous one was just used. Only the current 30-second period is accepted. Keep the phone and computer clocks synchronized.
5. A successful code starts an eight-hour session. Five incorrect codes exhaust a challenge. Five failures across challenges within the same five-minute window also pause verification for the account until the window ends.

### Local checks

```powershell
npm run lint --prefix frontend
npm run build --prefix frontend
npm test --prefix backend
```

The authentication tests use a fresh in-memory Firestore mock and disposable keys. Future emulator tests must use `NODE_ENV=test`, the local Firestore emulator, and the `demo-clientflow` project. The cloud setup above is for manual verification.
