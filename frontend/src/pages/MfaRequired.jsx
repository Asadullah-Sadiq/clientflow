import { useState } from 'react'
import { authRequest } from '../api.js'

export default function MfaRequired({ onLogout }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function handleLogout() {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await authRequest('logout', {})
      onLogout()
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  return (
    <>
      <h1>MFA required</h1>
      <p className="mt-3 leading-relaxed text-slate-600">
        Your password was accepted. Sign-in requires a code from Google Authenticator.
        Verification is currently unavailable.
      </p>
      {error && <p role="alert" className="mt-4">{error}</p>}
      <button className="primary mt-6" disabled={busy} onClick={handleLogout}>
        {busy ? 'Signing out…' : 'Sign out'}
      </button>
    </>
  )
}
