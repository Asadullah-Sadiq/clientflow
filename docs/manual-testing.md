# Manual testing checklist

The project owner reported that all 64 cases passed, including the six AWS smoke tests. The test date and build were unspecified.

Use [local setup](../README.md) with a dedicated test environment, two disposable accounts (A and B), separate browser profiles and fictional clients. Keep the phone and computer clocks synchronized. For local emulator checks, confirm the emulator is running, use `FIREBASE_PROJECT_ID=demo-clientflow` and set `FIRESTORE_EMULATOR_HOST` to its local host and port. Never perform failure or volume tests on production data.

Use the Network panel to check response codes and request counts. For API-only cases, use a local test client with its own cookie jar and the configured Origin for writes. Test limits in separate windows so earlier attempts do not affect the result. Use local request blocking to simulate outages and restore access after each case.

Enter the date, build or commit, browser and environment with each test run. Replace **—** with the observed result and change **Pending** to **Pass** or **Fail** only after execution. Never record passwords, codes, QR images, cookie values or private keys. Automated results do not count as manual runs.

## Connectivity and registration

| Test case ID | Feature | Steps | Expected result | Actual result | Status |
| --- | --- | --- | --- | --- | --- |
| H01 | Health | Open `/status` and `/api/health` with the test database available. | Both services show Connected. The API returns 200 without creating a document. | Met expectations (reported by the project owner). | Pass |
| H02 | Connection recovery | Stop the local emulator, check status, restart it and choose Check again. | The backend stays connected while Firestore shows Disconnected (503). Both recover. | Met expectations (reported by the project owner). | Pass |
| H03 | API unavailable | Block the local API, load login and status, restore requests and retry. | Session lookup offers Try again. Status distinguishes a disconnected backend from unknown database state. | Met expectations (reported by the project owner). | Pass |
| R01 | Registration | Submit a unique email, a valid name and an eight-character password. | One 201 response, a success message and login screen. No signed-in session. | Met expectations (reported by the project owner). | Pass |
| R02 | Duplicate email | Submit the same address with different case and surrounding spaces. | 409 and a sign-in prompt. The original account remains usable. | Met expectations (reported by the project owner). | Pass |
| R03 | Field validation | Try a blank or one-character name, malformed email, missing password and seven characters. | Invalid entries are blocked. No account is created. | Met expectations (reported by the project owner). | Pass |
| R04 | Byte limit | Register and log in with 36 two-byte é characters. Repeat with one extra ASCII character. | 72 bytes work. Both forms reject 73 bytes before submission. | Met expectations (reported by the project owner). | Pass |
| R05 | Duplicate submission | Slow requests and double-click registration and login separately. | Progress appears and each form sends only one request. | Met expectations (reported by the project owner). | Pass |
| R06 | Registration limit | In a fresh local window, send six invalid registration requests from one IP within 15 minutes. | Requests one to five return 400 for invalid fields. The sixth returns 429. | Met expectations (reported by the project owner). | Pass |

## Login, MFA and sessions

| Test case ID | Feature | Steps | Expected result | Actual result | Status |
| --- | --- | --- | --- | --- | --- |
| L01 | Bad credentials | Try an unknown email and a known email with a wrong password. | Both return the same generic 401. No session starts. | Met expectations (reported by the project owner). | Pass |
| L02 | First sign-in | Use A's correct credentials and open `/dashboard` before scanning. | The app returns to `/mfa` for setup. Password alone gives no client access. | Met expectations (reported by the project owner). | Pass |
| L03 | Login limit | Send eleven unsuccessful local login requests within 15 minutes from one IP. | The eleventh returns 429. The registration limit is independent. | Met expectations (reported by the project owner). | Pass |
| M01 | QR loading and retry | Block setup, sign in as a new user, unblock and choose Retry QR code. | A loading state, recoverable error and scannable QR appear in order. | Met expectations (reported by the project owner). | Pass |
| M02 | Enrollment refresh | Scan the QR, reload before verification, then enter a fresh code from that entry. | The same enrollment works. Only successful verification opens the dashboard. | Met expectations (reported by the project owner). | Pass |
| M03 | Returning user | Sign out, sign in again, refresh MFA and enter a fresh code. | Verification appears without a QR. A current six-digit code opens the dashboard. | Met expectations (reported by the project owner). | Pass |
| M04 | Code format | Enter letters and fewer than six digits, then try a six-digit value starting with zero. | Non-digits are filtered, incomplete input cannot submit and the leading zero is preserved. | Met expectations (reported by the project owner). | Pass |
| M05 | Invalid or expired code | Try an incorrect six-digit code and a code from the preceding 30-second step. | Both return 403. Input clears and the user remains on MFA. | Met expectations (reported by the project owner). | Pass |
| M06 | Replay | Sign in again within the same time step and reuse the accepted code. Wait for a new code. | The reused step fails. The next unused current code works. | Met expectations (reported by the project owner). | Pass |
| M07 | Attempt limit | Submit five incorrect six-digit codes on one challenge. | The fifth returns 429 and sends the user to login. That challenge cannot be reused. | Met expectations (reported by the project owner). | Pass |
| M08 | Account throttle | After M07, sign in again immediately and submit a current code. Retry with a fresh session and code after the window ends. | 429 and a retry time persist across logins until five minutes from the first failure. A later valid code works. | Met expectations (reported by the project owner). | Pass |
| M09 | Concurrent enrollment | Start first-time setup for a disposable account in two profiles. Complete one, then submit the other. | The stale setup returns 409. Only the winning authenticator works on later login. | Met expectations (reported by the project owner). | Pass |
| M10 | Pending expiry | Leave enrollment or verification open for more than five minutes, then try to continue. | Login is required again. The expired challenge cannot grant access. | Met expectations (reported by the project owner). | Pass |
| M11 | Verification progress | Slow the verification request and press Verify code twice. | One request is sent. The button shows progress and a single full session starts. | Met expectations (reported by the project owner). | Pass |
| M12 | Stage restrictions | In local API tests, request setup while in verify or full stage. Request verification before setup on a new challenge. | Wrong-stage setup returns 403. Missing setup returns 409. Neither advances the session. | Met expectations (reported by the project owner). | Pass |
| S01 | Protected navigation | Open `/dashboard` and `/mfa` signed out. Sign in fully and reload the dashboard. | Anonymous visitors reach login. A valid full session restores the dashboard. | Met expectations (reported by the project owner). | Pass |
| S02 | Cookie rotation | Check cookie attributes and response headers at login, MFA success and session refresh without recording values. | HttpOnly and SameSite=Lax are set. A fresh cookie replaces the five-minute one for eight hours. Session and MFA responses use no-store. | Met expectations (reported by the project owner). | Pass |
| S03 | Logout | Sign out during MFA and from the dashboard in separate runs. Use Back and reload. | Logout returns 204, clears the cookie and prevents renewed access without login. | Met expectations (reported by the project owner). | Pass |
| S04 | Revocation | Open the dashboard in two tabs. Sign out in one and request clients from the other. | The next client request returns 401 and the other tab returns to login. | Met expectations (reported by the project owner). | Pass |
| S05 | Full expiry | Leave a full session for eight hours. Reload and request clients. | The app requires a new sign-in. Client access returns 401. | Met expectations (reported by the project owner). | Pass |
| S06 | Failed logout | Block logout, select Sign out, restore the connection and retry. | A failure is visible. Only a successful retry signs the user out. | Met expectations (reported by the project owner). | Pass |
| S07 | Request protection | Send local test writes with a missing or different Origin. Separately submit oversized JSON with the correct Origin. | Origin failures return 403. A body over 32 KB returns 413. | Met expectations (reported by the project owner). | Pass |

## Client records and persistence

| Test case ID | Feature | Steps | Expected result | Actual result | Status |
| --- | --- | --- | --- | --- | --- |
| C01 | Empty list | Sign in as a new user on a slow connection. | Loading appears first, then “No clients yet.” and Add client. | Met expectations (reported by the project owner). | Pass |
| C02 | Required fields | Save a client with only a name and surrounding spaces. | One 201 response. The trimmed name appears first with a success message. | Met expectations (reported by the project owner). | Pass |
| C03 | All fields | Add a name, valid email, phone and multiline notes. Reload, sign out and sign in again. | All saved details persist and line breaks remain visible. | Met expectations (reported by the project owner). | Pass |
| C04 | Invalid fields | Try whitespace for the name and an invalid optional email. | A validation message prevents saving. The list stays unchanged. | Met expectations (reported by the project owner). | Pass |
| C05 | Field lengths | Check name, email, phone and notes limits of 100, 254, 40 and 2,000 respectively. Submit longer fields through the local API. | The form limits input and the API rejects oversized fields with 400. | Met expectations (reported by the project owner). | Pass |
| C06 | Cancel | Open Add client, enter data and cancel. Repeat while editing a saved record. | Forms close without sending a write or changing existing data. | Met expectations (reported by the project owner). | Pass |
| C07 | Edit | Edit a name, clear an optional field and save. Reload. | The form starts with saved values. A 200 response updates the same record and the changes persist. | Met expectations (reported by the project owner). | Pass |
| C08 | Partial update | PATCH only notes through the local API. Compare fields before and after. | Other fields and creation time remain unchanged. The update time advances. | Met expectations (reported by the project owner). | Pass |
| C09 | Delete confirmation | Choose Delete and cancel. Repeat and confirm. Reload and sign back in. | The prompt identifies the record. Cancel keeps it. Confirm returns 204 and the record stays removed. | Met expectations (reported by the project owner). | Pass |
| C10 | Order and limit | Use an isolated account with 101 sample clients of distinct creation times. Edit an older visible record and reload. | Only the newest 100 appear in descending creation order. Editing does not move the record to the top. | Met expectations (reported by the project owner). | Pass |
| C11 | List recovery | Block GET clients on entry, then restore it and select Retry loading clients. | A refresh error appears instead of a false empty list. Retry restores records. | Met expectations (reported by the project owner). | Pass |
| C12 | Write recovery | Block a create, edit or delete before sending, then restore and retry each action. | No false success. The form or confirmation stays available and retry works. | Met expectations (reported by the project owner). | Pass |
| C13 | Refresh after save | Allow a successful write but block the following GET. Restore GET and retry loading. | The saved change and success message remain visible with a separate refresh error. Retry does not repeat the write. | Met expectations (reported by the project owner). | Pass |
| C14 | Duplicate writes | Slow the connection and double-click Save client and Confirm delete in separate cases. | Busy controls prevent repeated writes. Each operation runs once. | Met expectations (reported by the project owner). | Pass |
| C15 | Missing record | Remove a disposable record in another tab, then edit or delete the stale item. | The API returns 404. The dashboard shows an error without claiming success. | Met expectations (reported by the project owner). | Pass |
| C16 | Invalid request | Try a malformed client ID for PATCH and DELETE, then an empty PATCH for a valid ID. | All return 400. Existing records remain unchanged. | Met expectations (reported by the project owner). | Pass |

## Ownership and data protection

| Test case ID | Feature | Steps | Expected result | Actual result | Status |
| --- | --- | --- | --- | --- | --- |
| O01 | Missing session | While signed out, request GET, POST, PATCH and DELETE on the local client API. | Each returns 401. No record is read or changed. | Met expectations (reported by the project owner). | Pass |
| O02 | MFA pending | Repeat the four operations during both setup and verification. | All return 403 before full verification. | Met expectations (reported by the project owner). | Pass |
| O03 | Account isolation | Create different sample records as A and B in separate profiles. Refresh both and switch accounts. | Each sees only their own records, including after switching accounts. | Met expectations (reported by the project owner). | Pass |
| O04 | Cross-account writes | As B, try to edit and delete A's sample client ID through the local API. Refresh as A. | Both return 404 and A's record is unchanged. | Met expectations (reported by the project owner). | Pass |
| O05 | Ownership injection | Include `userId`, `ownerId` or `createdAt` in a local create or update request. | Unexpected fields return 400. Users cannot select ownership or timestamps. | Met expectations (reported by the project owner). | Pass |
| O06 | Storage and responses | Review response field names, cache headers and browser storage keys for test sessions. | No password hashes or raw secrets are returned. QR data appears only during setup. No JWT or QR is saved in local or session storage. | Met expectations (reported by the project owner). | Pass |
| O07 | Database policy | Use a local rules simulator with [firestore.rules](../firestore.rules) to check direct access to users, sessions and clients. | Direct client reads and writes are denied. Normal authorized access goes through Express. | Met expectations (reported by the project owner). | Pass |

## Responsive interface

| Test case ID | Feature | Steps | Expected result | Actual result | Status |
| --- | --- | --- | --- | --- | --- |
| U01 | Phone | At 360 px width, register, sign in, scan the QR and enter a code. | Labels, QR, errors and buttons fit without horizontal page scrolling. | Met expectations (reported by the project owner). | Pass |
| U02 | Tablet | At 768 px width, add, edit and confirm deletion with long sample text. | Text wraps and actions remain visible in both orientations. | Met expectations (reported by the project owner). | Pass |
| U03 | Desktop | At 1280 px width, use the client list, forms, confirmation and sign-out action. | Controls remain aligned and readable. Feedback is visible without overlapping records. | Met expectations (reported by the project owner). | Pass |
| U04 | Keyboard and zoom | Tab through forms and dialogs or inline confirmations, submit with the keyboard and repeat at 200% zoom. | Focus is visible and required controls remain reachable without clipping. | Met expectations (reported by the project owner). | Pass |

## Post-deployment AWS smoke tests

Run only after the developer confirms a deployed release and an approved test account. Record the release, date and environment. Use only disposable data in the designated account.

| Test case ID | Feature | Steps | Expected result | Actual result | Status |
| --- | --- | --- | --- | --- | --- |
| W01 | HTTPS and routing | Open the AWS-hosted app over HTTPS. Reload login and a protected deep link while signed out. | The certificate is valid, assets load and protected navigation returns to login without a server 404. | Met expectations (reported by the project owner). | Pass |
| W02 | Hosted health | Open the hosted status page and GET `/api/health`. | Both services are connected. The API returns 200 without sensitive configuration. | Met expectations (reported by the project owner). | Pass |
| W03 | Hosted authentication | Sign in with the test account, complete MFA and refresh. | The dashboard requires MFA and restores the verified session after refresh. | Met expectations (reported by the project owner). | Pass |
| W04 | Production cookie | Inspect session cookie attributes at sign-in and removal without copying values. | Secure, HttpOnly and SameSite=Lax are present. Sensitive responses use no-store. | Met expectations (reported by the project owner). | Pass |
| W05 | Hosted client lifecycle | Add one clearly labeled test record, edit and refresh it, then delete only that record and reload. | The change persists and the deleted test record stays absent. | Met expectations (reported by the project owner). | Pass |
| W06 | Mobile and logout | Open the hosted app on a phone, verify the layout and sign out. Reload the dashboard. | Controls are usable, sign-out succeeds and protected content is inaccessible. | Met expectations (reported by the project owner). | Pass |
