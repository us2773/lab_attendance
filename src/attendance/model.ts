import type { Measurement } from './client'

export type Event = { id: string; time: number; tag: string; invalid: boolean }
export type Segment = { start: number; end: number; startId: string; endId?: string; ongoing?: boolean }
export type Day = { segments: Segment[]; events: Event[]; invalid: boolean; minutes: number | null }
const tags = new Set(['入室', '退室', '外出', '戻り'])

export function localDay(date: Date): string {
  const y = date.getFullYear(), m = String(date.getMonth() + 1).padStart(2, '0'), d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function dayBounds(key: string): [number, number] {
  const [y, m, d] = key.split('-').map(Number)
  return [new Date(y, m - 1, d).getTime(), new Date(y, m - 1, d + 1).getTime()]
}

export function summarize(records: Measurement[], key: string, now = Date.now()): Day {
  const events: Event[] = records.filter((r) => r.tag !== null && tags.has(r.tag) && Date.parse(r.captured_at) <= now).map((r) => ({ id: r.measurement_id, time: Date.parse(r.captured_at), tag: r.tag!, invalid: false })).sort((a, b) => a.time - b.time)
  const segments: Segment[] = []
  let state: 'unknown' | 'inside' | 'outside' | 'away' = 'unknown'
  let open: Event | null = null
  for (const event of events) {
    if (event.tag === '入室' && (state === 'unknown' || state === 'outside')) { state = 'inside'; open = event }
    else if (event.tag === '戻り' && state === 'away') { state = 'inside'; open = event }
    else if ((event.tag === '外出' || event.tag === '退室') && state === 'inside' && open) {
      if (event.time > open.time) segments.push({ start: open.time, end: event.time, startId: open.id, endId: event.id })
      else { event.invalid = true; open.invalid = true }
      state = event.tag === '外出' ? 'away' : 'outside'; open = null
    } else {
      event.invalid = true
      if (open) { open.invalid = true; open = null }
      state = 'unknown'
    }
  }
  if (open && now > open.time) segments.push({ start: open.time, end: now, startId: open.id, ongoing: true })
  const [start, end] = dayBounds(key)
  const dayEvents = events.filter((e) => e.time >= start && e.time < end)
  const invalid = dayEvents.some((e) => e.invalid)
  const clipped = segments.filter((s) => s.start < end && s.end > start).map((s) => ({ ...s, start: Math.max(start, s.start), end: Math.min(end, s.end) }))
  return { segments: clipped, events: dayEvents, invalid, minutes: invalid || (!clipped.length && !dayEvents.length) ? null : Math.floor(clipped.reduce((sum, s) => sum + s.end - s.start, 0) / 60000) }
}

export function validateChange(records: Measurement[], changed: Measurement, now = Date.now()): string | null {
  const at = Date.parse(changed.captured_at)
  if (!Number.isFinite(at) || at > now) return '未来の日時や不正な日時は指定できません'
  if (records.some((r) => r.measurement_id !== changed.measurement_id && Math.floor(Date.parse(r.captured_at) / 1000) === Math.floor(at / 1000))) return '同じ秒の記録があります'
  const entries = [...records.filter((r) => r.measurement_id !== changed.measurement_id), changed].filter((r) => r.tag && tags.has(r.tag)).sort((a, b) => Date.parse(a.captured_at) - Date.parse(b.captured_at))
  for (let i = 0; i < entries.length; i++) {
    const previous = entries[i - 1]?.tag, tag = entries[i].tag
    const valid = tag === '入室' ? !previous || previous === '退室' : tag === '退室' ? previous === '入室' || previous === '戻り' : tag === '外出' ? !previous || previous === '入室' || previous === '戻り' : previous === '外出'
    if (!valid) return '記録の前後が矛盾しています。入室・退室・外出・戻りの順序を確認してください'
  }
  return null
}

export function duration(minutes: number | null): string {
  if (minutes === null) return '—'
  return `${Math.floor(minutes / 60)}h${String(minutes % 60).padStart(2, '0')}m`
}
