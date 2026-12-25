export type User = { user_id: string; name: string }
export type Measurement = { measurement_id: string; captured_at: string; tag: string | null }

export async function writeAttendance(userId: string, method: 'POST' | 'PATCH' | 'DELETE', id?: string, data?: { captured_at: string; tag?: string }): Promise<void> {
  const path = `/api/v3/users/${encodeURIComponent(userId)}/measurements${id ? `/${encodeURIComponent(id)}` : ''}`
  const response = await fetch(path, { method, ...(data ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) } : {}) })
  if (!response.ok) throw new Error(`記録を更新できませんでした（${response.status}）`)
}

async function getJson(path: string): Promise<unknown> {
  const response = await fetch(path, { cache: 'no-store' })
  if (!response.ok) throw new Error(`APIに接続できませんでした（${response.status}）`)
  return response.json()
}

export async function loadAttendance(): Promise<{ users: User[]; records: Record<string, Measurement[]> }> {
  const body = await getJson('/api/v3/users')
  if (!body || typeof body !== 'object' || !('users' in body) || !Array.isArray(body.users) ||
      !body.users.every((u: unknown) => u && typeof u === 'object' && 'user_id' in u && typeof u.user_id === 'string' && 'name' in u && typeof u.name === 'string')) {
    throw new Error('利用者一覧の応答を読み取れませんでした')
  }
  const users = body.users as User[]
  const histories = await Promise.all(users.map(async (user) => {
    const history = await getJson(`/api/v3/users/${encodeURIComponent(user.user_id)}/measurements`)
    if (!history || typeof history !== 'object' || !('measurements' in history) || !Array.isArray(history.measurements) ||
        !history.measurements.every((m: unknown) => m && typeof m === 'object' && 'measurement_id' in m && typeof m.measurement_id === 'string' && 'captured_at' in m && typeof m.captured_at === 'string' && !Number.isNaN(Date.parse(m.captured_at)) && 'tag' in m && (m.tag === null || typeof m.tag === 'string'))) {
      throw new Error(`${user.name}さんの記録を読み取れませんでした`)
    }
    return [user.user_id, history.measurements as Measurement[]] as const
  }))
  return { users, records: Object.fromEntries(histories) }
}
