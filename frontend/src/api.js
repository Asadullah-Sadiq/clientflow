export async function checkHealth() {
  const response = await fetch('/api/health', {
    signal: AbortSignal.timeout(12000),
  })

  const data = await response.json()
  // Express still reports its own status when a Firestore check returns 503.
  if (data.backend !== 'ok') throw new Error('Unexpected health response')
  return data
}
