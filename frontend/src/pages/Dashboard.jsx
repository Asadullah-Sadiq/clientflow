import { useCallback, useEffect, useState } from 'react'
import { apiRequest } from '../api.js'
import SignOutButton from '../SignOutButton.jsx'

const button = 'rounded-lg px-4 py-2 text-sm font-semibold disabled:opacity-50'
const field = 'mt-1 w-full rounded-lg border border-slate-300 px-3 py-2'

export default function Dashboard({ onSession }) {
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [listError, setListError] = useState('')
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [form, setForm] = useState(null)
  const [editing, setEditing] = useState(null)
  const [deleting, setDeleting] = useState(null)
  const [busy, setBusy] = useState(false)

  const handleSessionError = useCallback(err => {
    if (err.status !== 401 && err.status !== 403) return false
    onSession({ stage: 'anonymous', notice: 'Please sign in again to access your clients.' })
    return true
  }, [onSession])

  const loadClients = useCallback(async signal => {
    setLoading(true)
    setListError('')
    try {
      const data = await apiRequest('/api/clients', 'GET', undefined, signal)
      if (!signal?.aborted) setItems(data.items)
    } catch (err) {
      if (!signal?.aborted && !handleSessionError(err)) setListError('Could not refresh the client list.')
    } finally {
      if (!signal?.aborted) setLoading(false)
    }
  }, [handleSessionError])

  useEffect(() => {
    const controller = new AbortController()
    Promise.resolve().then(() => { if (!controller.signal.aborted) loadClients(controller.signal) })
    return () => controller.abort()
  }, [loadClients])

  function openForm(item) {
    setEditing(item?.id)
    setDeleting(null)
    setForm({ name: item?.name ?? '', email: item?.email ?? '', phone: item?.phone ?? '', notes: item?.notes ?? '' })
    setNotice('')
    setError('')
  }

  function handleChange(event) {
    setForm({ ...form, [event.target.name]: event.target.value })
    setError('')
  }

  async function handleSave(event) {
    event.preventDefault()
    if (busy) return
    if (!form.name.trim()) { setError('Enter a client name.'); return }
    setBusy(true)
    setError('')
    try {
      const path = editing ? '/api/clients/' + editing : '/api/clients'
      const { item } = await apiRequest(path, editing ? 'PATCH' : 'POST', form)
      setItems(current => editing ? current.map(row => row.id === editing ? item : row) : [item, ...current].slice(0, 100))
      setNotice(editing ? 'Client updated.' : 'Client added.')
      setForm(null)
      await loadClients()
    } catch (err) {
      if (!handleSessionError(err)) setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function handleDelete() {
    if (busy || !deleting) return
    setBusy(true)
    setError('')
    try {
      await apiRequest('/api/clients/' + deleting.id, 'DELETE')
      setItems(current => current.filter(item => item.id !== deleting.id))
      setNotice('Client deleted.')
      setDeleting(null)
      await loadClients()
    } catch (err) {
      if (!handleSessionError(err)) setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const locked = busy || loading
  return (
    <main className="client-dashboard min-h-dvh bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4">
          <span className="flex items-center gap-2 text-xl font-bold"><i className="brand-mark" />ClientFlow</span>
          <div className="[&_button]:mt-0"><SignOutButton onSession={onSession} disabled={busy} /></div>
        </div>
      </header>
      <section className="mx-auto max-w-6xl px-5 py-10">
        <div className="mb-6 flex items-center justify-between gap-3">
          <div className="dashboard-heading"><p className="dashboard-eyebrow">CLIENT WORKSPACE</p><h1 className="text-3xl font-semibold tracking-tight">Clients</h1><p className="dashboard-subtitle">Keep your client details organized in one place.</p></div>
          <button className={button + ' bg-indigo-600 text-white'} disabled={locked || !!form || !!deleting} onClick={() => openForm()}>Add client</button>
        </div>
        {notice && <p role="status" className="mb-4 text-emerald-800">{notice}</p>}
        {form && <form onSubmit={handleSave} className="mb-5 rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="mb-4 text-lg font-semibold">{editing ? 'Edit client' : 'Add client'}</h2>
          <fieldset disabled={busy} className="grid gap-4 sm:grid-cols-2">
            {['name', 'email', 'phone'].map(key => <label key={key} className="text-sm font-medium">
              {key === 'name' ? 'Name (required)' : key === 'email' ? 'Email' : 'Phone'}
              <input className={field} name={key} type={{name:'text', email:'email', phone:'tel'}[key]}
                required={key === 'name'} maxLength={{name:100, email:254, phone:40}[key]} value={form[key]} onChange={handleChange} />
            </label>)}
            <label className="text-sm font-medium sm:col-span-2">Notes
              <textarea className={field} name="notes" rows={3} maxLength={2000} value={form.notes} onChange={handleChange} />
            </label>
          </fieldset>
          <div className="mt-4 flex gap-2">
            <button className={button + ' bg-indigo-600 text-white'} disabled={locked}>{busy ? 'Saving…' : 'Save client'}</button>
            <button type="button" className={button} disabled={busy} onClick={() => { setForm(null); setError('') }}>Cancel</button>
          </div>
        </form>}
        {deleting && <div className="mb-5 rounded-xl border border-red-200 bg-white p-5">
          <h2 className="font-semibold">Delete {deleting.name}?</h2>
          <button className={button + ' mt-3 bg-red-700 text-white'} disabled={locked} onClick={handleDelete}>{busy ? 'Deleting…' : 'Confirm delete'}</button>
          <button className={button} disabled={busy} onClick={() => { setDeleting(null); setError('') }}>Cancel</button>
        </div>}
        {error && <p role="alert" className="mb-3 text-red-700">{error}</p>}
        {listError && <div role="alert" className="mb-4 text-slate-700">{listError} <button className="font-semibold text-indigo-700" onClick={() => loadClients()}>Retry loading clients</button></div>}
        {loading && <p role="status" className="mb-4">Loading clients…</p>}
        {!loading && !listError && !items.length && <p className="rounded-xl border border-slate-200 bg-white py-12 text-center text-slate-600">No clients yet.</p>}
        {items.length > 0 && <ul className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
          {items.map(item => <li key={item.id} className="grid gap-3 p-5 sm:grid-cols-[1fr_1fr_auto]">
            <div className="min-w-0 break-words"><h2 className="font-semibold">{item.name}</h2>
              <p className="text-sm text-slate-600">{item.email}</p><p className="text-sm text-slate-600">{item.phone}</p></div>
            <p className="min-w-0 whitespace-pre-wrap break-words text-sm text-slate-600">{item.notes}</p>
            <div className="flex items-start gap-4 text-sm font-semibold">
              <button className="text-indigo-700 disabled:opacity-50" disabled={locked || !!form || !!deleting} onClick={() => openForm(item)}>Edit</button>
              <button className="text-red-700 disabled:opacity-50" disabled={locked || !!form || !!deleting} onClick={() => { setDeleting(item); setError(''); setNotice('') }}>Delete</button>
            </div>
          </li>)}
        </ul>}
      </section>
    </main>
  )
}
