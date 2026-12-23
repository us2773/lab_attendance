export async function checkHealth(): Promise<void> {
  const response = await fetch('/api/health', { cache: 'no-store' })
  if (!response.ok) throw new Error('Health request failed')

  const body: unknown = await response.json()
  if (typeof body !== 'object' || body === null || !('status' in body) || body.status !== 'ok') {
    throw new Error('Unexpected health response')
  }
}
