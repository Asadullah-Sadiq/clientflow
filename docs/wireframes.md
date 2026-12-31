# ClientFlow wireframes

These four original wireframes show the intended controls and user states. The released dashboard renders client records as a responsive list. The [architecture](architecture.md) describes the implemented screen structure and status page.

## 1. Registration

```text
+----------------------------------------+
| ClientFlow                             |
| Create an account                      |
| Name      [_________________________]  |
| Email     [_________________________]  |
| Password  [_________________________]  |
| [Create account]                       |
| Already registered? Sign in            |
+----------------------------------------+
```

- **Validation** — Show field messages for missing or invalid values. Require at least 8 characters and at most 72 UTF-8 bytes for the password.
- **Loading** — Show “Creating account…” and disable the submit button.
- **Error** — If the email is already registered, direct the user to sign in. For a network or server error, keep the form visible and allow a retry.
- **Success** — Open Login and tell the user the account was created.

## 2. Login

```text
+----------------------------------------+
| ClientFlow                             |
| Sign in                                |
| Email     [_________________________]  |
| Password  [_________________________]  |
| [Sign in]                              |
| New to ClientFlow? Create an account   |
+----------------------------------------+
```

- **Validation** — Show a message for a missing or invalid email, a missing password, or a password exceeding 72 UTF-8 bytes.
- **Loading** — Show “Signing in…” and disable submit.
- **Error** — Show “Email or password is incorrect” for either kind of credential failure. If rate limited, ask the user to try again later.
- **Success** — Open the MFA screen in setup mode for a first-time user or verification mode for an enrolled user.

## 3. MFA setup and verification

```text
+----------------------------------------+
| ClientFlow                             |
| Set up Google Authenticator            |
| Scan this QR code in the app.          |
|             [ QR code ]                |
| Six-digit code  [______]               |
| [Verify code]                          |
+----------------------------------------+

+----------------------------------------+
| ClientFlow                             |
| Verify your sign-in                    |
| Enter the code from your authenticator.|
| Six-digit code  [______]               |
| [Verify code]                          |
+----------------------------------------+
```

- **Loading** — In setup mode show “Loading QR code…” and disable verification until it loads. During verification show “Verifying…” and disable submit.
- **Validation** — Require exactly six digits. Keep the input as text so codes can start with zero.
- **Error** — Offer a retry if the QR request fails while the session is still valid. For a rejected code, ask for a fresh code. If setup is required, show the QR before accepting another code. If the session expired, enrollment already completed, or the challenge is exhausted, return to Login with a short explanation. For temporary account-wide throttling, ask the user to wait and try again. If the challenge expires while waiting, return to Login.
- **Success** — Open Clients after the server confirms a full session.

## 4. Client dashboard

```text
+-------------------------------------------------------------+
| ClientFlow / Clients                            [Sign out]  |
| [Add client]                                                |
| Name       | Email       | Phone       | Notes   | Actions |
| Sample     | sample@...  | 555-0100    | Call... | Edit    |
|            |             |             |         | Delete  |
+-------------------------------------------------------------+

+----------------------------------------+
| Add client / Edit client               |
| Name*     [_________________________]  |
| Email     [_________________________]  |
| Phone     [_________________________]  |
| Notes     [_________________________]  |
| [Save] [Cancel]                        |
+----------------------------------------+

+----------------------------------------+
| Delete this client?                    |
| [Delete] [Cancel]                      |
+----------------------------------------+
```

- **Loading** — Show “Loading clients…” before the first list result. Show progress and disable the active action while saving, deleting, or signing out.
- **Empty** — Show “No clients yet” and keep Add client visible.
- **Validation** — Mark name as required, validate email when supplied, and show messages for values exceeding field limits.
- **Error** — Show a retry action when the list fails to load. Keep entered form values if the save itself fails. Show delete or sign-out failures without presenting the action as completed. If the dashboard receives an expired or invalid session response, clear its data and return to Login.
- **Success** — Close the form or confirmation and update the visible list after a successful add, edit, or delete. Then reload the list. If that reload fails, show “Change saved. Could not refresh clients” and offer “Retry loading clients.” The retry only reloads the list. Return to Login after sign-out.

While checking the session on refresh, show a loading message before deciding which screen to display. Anonymous or expired sessions go to Login when accessing protected screens, and pending sessions go to MFA.
