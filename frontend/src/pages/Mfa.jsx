import { useEffect, useState } from 'react'
import { authRequest } from '../api.js'
import SignOutButton from '../SignOutButton.jsx'

function requiresLogin(error) {
  return error.status === 401 || error.code === 'MFA_ALREADY_ENROLLED' ||
    error.code === 'MFA_CHALLENGE_EXHAUSTED'
}

export default function Mfa({ stage, onSession }) {
  const enrolling = stage === 'enroll'
  const [qr, setQr] = useState('')
  const [loadingQr, setLoadingQr] = useState(enrolling)
  const [token, setToken] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [retryAt, setRetryAt] = useState(0)

  useEffect(() => {
    if (!loadingQr) return
    let active = true
    async function loadQr() {
      try {
        const result = await authRequest('mfa/setup', {})
        if (active) setQr(result.qrDataUrl)
      } catch (err) {
        if (!active) return
        if (requiresLogin(err)) onSession({ stage: 'anonymous', notice: err.message })
        else setError(err.message)
      } finally {
        if (active) setLoadingQr(false)
      }
    }
    loadQr()
    return () => { active = false }
  }, [loadingQr, onSession])

  useEffect(() => {
    if (!retryAt) return
    const timer = setTimeout(() => {
      setRetryAt(0)
      setError('')
    }, Math.max(0, retryAt - Date.now()))
    return () => clearTimeout(timer)
  }, [retryAt])

  function handleTokenChange(event) {
    setToken(event.target.value.replace(/\D/g, ''))
    setError('')
  }

  const disabled = busy || retryAt > 0 || (enrolling && !qr)
  async function handleVerify(event) {
    event.preventDefault()
    if (disabled || token.length !== 6) return
    setBusy(true)
    setError('')
    try {
      const result = await authRequest('mfa/verify', { token })
      onSession(result)
    } catch (err) {
      setToken('')
      if (requiresLogin(err)) {
        onSession({ stage: 'anonymous', notice: err.message })
      } else if (err.code === 'MFA_SETUP_REQUIRED') {
        setQr('')
        setLoadingQr(true)
      } else if (err.code === 'MFA_RATE_LIMITED') {
        const until = Date.now() + err.retryAfter * 1000
        setRetryAt(until)
        const time = new Date(until).toLocaleTimeString()
        setError(`Too many incorrect codes. Try again at ${time}.`)
      } else {
        setError(err.message)
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <h1>{enrolling ? 'Set up Google Authenticator' : 'Verify your sign-in'}</h1>
      <p className="mt-3 text-sm leading-6 text-slate-600">
        {enrolling
          ? 'In Google Authenticator, tap + and scan this QR code. Enter the code for ClientFlow below.'
          : 'Enter the current ClientFlow code from Google Authenticator.'}
      </p>
      {loadingQr && <p className="mt-4 text-center" role="status">Loading QR code…</p>}
      {qr && <img className="mx-auto mt-2 w-56" src={qr} alt="Scan with Google Authenticator to set up ClientFlow" />}
      {enrolling && !qr && !loadingQr && (
        <button className="primary mt-4" onClick={() => { setError(''); setLoadingQr(true) }}>
          Retry QR code
        </button>
      )}
      <form className="mt-5 space-y-4" onSubmit={handleVerify}>
        <label>
          Six-digit code
          <input type="text" inputMode="numeric" autoComplete="one-time-code"
            className="text-center font-mono tracking-[0.45em]" pattern="[0-9]{6}" maxLength={6}
            value={token} onChange={handleTokenChange} disabled={disabled} required />
        </label>
        {error && <p role="alert">{error}</p>}
        <button className="primary" type="submit" disabled={disabled || token.length !== 6}>
          {busy ? 'Verifying…' : 'Verify code'}
        </button>
      </form>
      <SignOutButton onSession={onSession} disabled={busy} />
    </>
  )
}
