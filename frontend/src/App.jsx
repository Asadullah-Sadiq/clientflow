import { useEffect, useState } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { authRequest } from './api.js'
import AuthForm from './pages/AuthForm.jsx'
import MfaRequired from './pages/MfaRequired.jsx'
import StatusPage from './pages/StatusPage.jsx'

function AuthPages() {
  const [stage, setStage] = useState('loading')

  useEffect(() => {
    let active = true
    authRequest('session')
      .then(session => {
        if (active) setStage(session.stage)
      })
      .catch(() => {
        if (active) setStage('error')
      })
    return () => { active = false }
  }, [])

  const pending = stage === 'enroll' || stage === 'verify'

  let content
  if (stage === 'loading') {
    content = <p role="status">Checking session…</p>
  } else if (stage === 'anonymous') {
    content = (
      <Routes>
        <Route path="/login" element={<AuthForm key="login" onLogin={setStage} />} />
        <Route path="/register" element={<AuthForm key="register" registering />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    )
  } else if (pending) {
    content = (
      <Routes>
        <Route path="/mfa" element={<MfaRequired onLogout={() => setStage('anonymous')} />} />
        <Route path="*" element={<Navigate to="/mfa" replace />} />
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
