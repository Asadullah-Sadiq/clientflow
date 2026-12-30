import { useState } from 'react'
import { authRequest } from './api.js'

export default function SignOutButton({ onSession, disabled }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function handleLogout() {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await authRequest('logout', {})
      onSession({ stage: 'anonymous' })
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  return (
    <>
      {error && <p role="alert" className="mt-4">{error}</p>}
      <button className="mt-5 w-full cursor-pointer text-sm font-semibold text-indigo-700 hover:underline disabled:opacity-50"
        disabled={busy || disabled} onClick={handleLogout}>
        {busy ? 'Signing out…' : 'Sign out'}
      </button>
    </>
  )
}
