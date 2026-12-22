export type User = { user_id: string; name: string }
export type Analysis = {
  analysis_id: string
  status: 'succeeded' | 'partial' | 'failed'
  result: { features: { id: string; label: string; value: number | null }[] } | null
  measurement: { measurement_id: string; user_id: string; captured_at: string } | null
  error: { code: string; message: string } | null
}

async function readResponse(response: Response): Promise<unknown> {
  const body: unknown = await response.json().catch(() => null)
  if (!response.ok) {
    const error = body && typeof body === 'object' && 'error' in body ? body.error : null
    const message = error && typeof error === 'object' && 'message' in error && typeof error.message === 'string'
      ? error.message : `APIへのリクエストに失敗しました（${response.status}）。`
    throw new Error(message)
  }
  return body
}

function isUser(value: unknown): value is User {
  return typeof value === 'object' && value !== null && 'user_id' in value && typeof value.user_id === 'string'
    && 'name' in value && typeof value.name === 'string'
}

export async function listUsers(): Promise<User[]> {
  const body = await readResponse(await fetch('/api/v2/users', { cache: 'no-store' }))
  if (!body || typeof body !== 'object' || !('users' in body) || !Array.isArray(body.users) || !body.users.every(isUser)) {
    throw new Error('利用者一覧の応答が不正です。')
  }
  return body.users
}

export async function registerUser(name: string): Promise<User> {
  const body = await readResponse(await fetch('/api/v2/users', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, allow_duplicate: false }),
  }))
  if (!isUser(body)) throw new Error('利用者登録の応答が不正です。')
  return body
}

export async function submitAnalysis(userId: string, capturedAt: string, video: Blob): Promise<Analysis> {
  const query = new URLSearchParams({ user_id: userId, captured_at: capturedAt })
  const body = await readResponse(await fetch(`/api/v2/analyses?${query}`, {
    method: 'POST', headers: { 'Content-Type': video.type || 'application/octet-stream' }, body: video,
  }))
  if (!body || typeof body !== 'object' || !('status' in body) || !['succeeded', 'partial', 'failed'].includes(String(body.status))
    || !('analysis_id' in body) || typeof body.analysis_id !== 'string') {
    throw new Error('分析結果の応答が不正です。')
  }
  return body as Analysis
}
