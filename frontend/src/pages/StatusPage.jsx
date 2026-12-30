import { useEffect, useState } from 'react'
import { checkHealth } from '../api.js'

const indicators = {
  Checking: 'bg-amber-500',
  Connected: 'bg-emerald-500',
  Disconnected: 'bg-red-500',
}

export default function StatusPage() {
  const [status, setStatus] = useState('Checking')

  useEffect(() => {
    let active = true

    async function refreshStatus() {
      const connected = await checkHealth().catch(() => false)
      if (active) setStatus(connected ? 'Connected' : 'Disconnected')
    }

    refreshStatus()
    const timer = setInterval(refreshStatus, 10000)
    return () => {
      active = false
      clearInterval(timer)
    }
  }, [])

  return (
    <main className="grid min-h-screen place-items-center bg-slate-50 p-6">
      <div className="text-center">
        <h1 className="text-5xl font-bold tracking-tight text-slate-900">
          Client<span className="text-indigo-600">Flow</span>
        </h1>
        <p role="status" className="mt-5 flex items-center justify-center gap-2 text-slate-700">
          <span className={`size-2.5 rounded-full ${indicators[status]}`} />
          Backend: {status}
        </p>
      </div>
    </main>
  )
}
