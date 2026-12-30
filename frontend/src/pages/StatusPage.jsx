import { useEffect, useState } from 'react'
import { checkHealth } from '../api.js'

const indicators = {
  Checking: 'bg-amber-500',
  Connected: 'bg-emerald-500',
  Disconnected: 'bg-red-500',
  'Not configured': 'bg-amber-500',
  Unknown: 'bg-slate-400',
}

function StatusRow({ label, status }) {
  return (
    <div className="flex items-center justify-between gap-6">
      <dt className="font-medium text-slate-700">{label}</dt>
      <dd className="flex items-center gap-2 text-slate-600">
        <span className={`size-2.5 rounded-full ${indicators[status]}`} />
        {status}
      </dd>
    </div>
  )
}

const firestoreLabels = {
  ok: 'Connected',
  not_configured: 'Not configured',
  unavailable: 'Disconnected',
}

export default function StatusPage() {
  const [health, setHealth] = useState(null)
  const [checking, setChecking] = useState(true)

  useEffect(() => {
    if (!checking) return
    const timer = setTimeout(async () => {
      const result = await checkHealth().catch(() => null)
      setHealth(result)
      setChecking(false)
    }, 0)
    return () => clearTimeout(timer)
  }, [checking])

  const backend = health ? 'Connected' : 'Disconnected'
  const firestore = firestoreLabels[health?.firestore] ?? 'Unknown'

  return (
    <main className="grid min-h-screen place-items-center bg-slate-50 p-6">
      <div className="w-full max-w-sm text-center">
        <h1 className="text-5xl font-bold tracking-tight text-slate-900">
          Client<span className="text-indigo-600">Flow</span>
        </h1>
        <dl aria-live="polite" className="mt-7 space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
          <StatusRow label="Backend" status={checking ? 'Checking' : backend} />
          <StatusRow label="Firestore" status={checking ? 'Checking' : firestore} />
        </dl>
        <button
          type="button"
          disabled={checking}
          onClick={() => setChecking(true)}
          className="mt-5 rounded-lg bg-indigo-600 px-4 py-2 font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
        >
          {checking ? 'Checking…' : 'Check again'}
        </button>
      </div>
    </main>
  )
}
