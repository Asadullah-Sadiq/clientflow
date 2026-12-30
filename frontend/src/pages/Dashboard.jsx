import SignOutButton from '../SignOutButton.jsx'

export default function Dashboard({ onSession }) {
  return (
    <>
      <h1>Dashboard</h1>
      <p className="mt-3 text-slate-600">Your identity is verified. You’re signed in to ClientFlow.</p>
      <SignOutButton onSession={onSession} />
    </>
  )
}
