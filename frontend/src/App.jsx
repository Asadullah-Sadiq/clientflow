import { useEffect, useState } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { authRequest } from './api.js'
import AuthForm from './pages/AuthForm.jsx'
import Mfa from './pages/Mfa.jsx'
import Dashboard from './pages/Dashboard.jsx'
import StatusPage from './pages/StatusPage.jsx'

function AuthPages() {
  const [session, setSession] = useState({ stage: 'loading' })
  const { stage, expiresAt } = session

  useEffect(() => {
    let active = true
    authRequest('session')
      .then(session => {
        if (active) setSession(session)
      })
      .catch(() => {
        if (active) setSession({ stage: 'error' })
      })
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (!expiresAt) return
    const timer = setTimeout(() => {
      setSession({ stage: 'anonymous', notice: 'Your session expired. Please sign in again.' })
    }, Math.max(0, expiresAt - Date.now()))
    return () => clearTimeout(timer)
  }, [expiresAt])

  let content
  if (stage === 'loading') {
    content = <p role="status">Checking session…</p>
  } else if (stage === 'anonymous') {
    content = (
      <Routes>
        <Route path="/login" element={<AuthForm key="login" onLogin={setSession} notice={session.notice} />} />
        <Route path="/register" element={<AuthForm key="register" registering />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    )
  } else if (stage === 'enroll' || stage === 'verify') {
    content = (
      <Routes>
        <Route path="/mfa" element={<Mfa stage={stage} onSession={setSession} />} />
        <Route path="*" element={<Navigate to="/mfa" replace />} />
      </Routes>
    )
  } else if (stage === 'full') {
    content = (
      <Routes>
        <Route path="/dashboard" element={<Dashboard onSession={setSession} />} />
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    )
  } else {
    content = (
      <div role="alert">
        <p>Unable to check your session.</p>
        <button className="primary" onClick={() => window.location.reload()}>Try again</button>
      </div>
    )
  }

  return (
    <main className="auth-background grid min-h-dvh place-items-center px-5 py-10">
      <div className="w-full max-w-[420px]">
        <div className="mb-7 flex items-center justify-center gap-2.5 text-[27px] font-bold tracking-tight">
          <span className="brand-mark" aria-hidden="true" />
          ClientFlow
        </div>
        <section className="rounded-3xl border border-slate-200 bg-white p-7 shadow-xl shadow-indigo-950/5 sm:p-10">
          {content}
        </section>
      </div>
    </main>
  )
}

export default function App() {
  return (
    <Routes>
      <Route path="/status" element={<StatusPage />} />
      <Route path="*" element={<AuthPages />} />
    </Routes>
  )
}
