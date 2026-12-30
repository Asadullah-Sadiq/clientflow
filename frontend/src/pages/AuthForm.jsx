import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { authRequest } from '../api.js'

export default function AuthForm({ registering = false, onLogin, notice }) {
  const navigate = useNavigate()
  const location = useLocation()
  const [form, setForm] = useState({ name: '', email: '', password: '' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  function handleChange(event) {
    setForm({ ...form, [event.target.name]: event.target.value })
    setError('')
  }

  async function handleSubmit(event) {
    event.preventDefault()
    if (busy) return
    if (registering && form.name.trim().length < 2) {
      setError('Enter a name with at least two characters.')
      return
    }
    if (registering && Array.from(form.password).length < 8) {
      setError('Use at least 8 characters for your password.')
      return
    }
    if (new TextEncoder().encode(form.password).length > 72) {
      setError('Password exceeds the 72-byte UTF-8 limit.')
      return
    }

    setBusy(true)
    setError('')
    try {
      if (registering) {
        await authRequest('register', form)
        navigate('/login', { replace: true, state: { registered: true } })
      } else {
        const session = await authRequest('login', { email: form.email, password: form.password })
        onLogin(session)
      }
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const title = registering ? 'Create an account' : 'Sign in'
  const progress = registering ? 'Creating account…' : 'Signing in…'

  return (
    <>
      <h1>{title}</h1>
      {notice && <p role="status" className="mt-3 text-sm text-slate-600">{notice}</p>}
      {!registering && location.state?.registered && (
        <p role="status" className="mt-3 text-sm text-emerald-700">Account created. Sign in to continue.</p>
      )}
      <form className="mt-6 space-y-5" onSubmit={handleSubmit}>
        {registering && (
          <label>
            Name
            <input name="name" autoComplete="name" required minLength={2} maxLength={100}
              value={form.name} onChange={handleChange} disabled={busy} />
          </label>
        )}
        <label>
          Email
          <input type="email" name="email" autoComplete="email" required maxLength={254}
            value={form.email} onChange={handleChange} disabled={busy} />
        </label>
        <label>
          Password
          <input type="password" name="password" required minLength={registering ? 8 : 1}
            autoComplete={registering ? 'new-password' : 'current-password'}
            value={form.password} onChange={handleChange} disabled={busy} />
          {registering && (
            <span className="mt-2 block text-xs font-normal text-slate-600">
              Use at least 8 characters and at most 72 UTF-8 bytes.
            </span>
          )}
        </label>
        {error && <p role="alert">{error}</p>}
        <button className="primary" type="submit" disabled={busy}>
          {busy ? progress : title}
        </button>
      </form>
      <p className="mt-6 text-center text-sm text-slate-600">
        {registering ? 'Already registered? ' : 'New to ClientFlow? '}
        <Link to={registering ? '/login' : '/register'}>
          {registering ? 'Sign in' : 'Create an account'}
        </Link>
      </p>
    </>
  )
}
