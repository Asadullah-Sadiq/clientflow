export async function checkHealth() {
  const response = await fetch('/api/health', {
    signal: AbortSignal.timeout(5000),
  })

  if (!response.ok) return false

  const data = await response.json()
  return data.status === 'ok'
}
