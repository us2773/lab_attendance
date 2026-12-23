import type { Measurement } from './client'

export type Event = { time: number; tag: string; invalid: boolean }
export type Segment = { start: number; end: number; ongoing?: boolean }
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
  const events: Event[] = records.filter((r) => r.tag !== null && tags.has(r.tag) && Date.parse(r.captured_at) <= now).map((r) => ({ time: Date.parse(r.captured_at), tag: r.tag!, invalid: false })).sort((a, b) => a.time - b.time)
  const segments: Segment[] = []
  let state: 'unknown' | 'inside' | 'outside' | 'away' = 'unknown'
  let open: Event | null = null
  for (const event of events) {
    if (event.tag === '入室' && (state === 'unknown' || state === 'outside')) { state = 'inside'; open = event }
    else if (event.tag === '戻り' && state === 'away') { state = 'inside'; open = event }
    else if ((event.tag === '外出' || event.tag === '退室') && state === 'inside' && open) {
      if (event.time > open.time) segments.push({ start: open.time, end: event.time })
      else { event.invalid = true; open.invalid = true }
      state = event.tag === '外出' ? 'away' : 'outside'; open = null
    } else {
      event.invalid = true
      if (open) { open.invalid = true; open = null }
      state = 'unknown'
    }
  }
  if (open && now > open.time) segments.push({ start: open.time, end: now, ongoing: true })
  const [start, end] = dayBounds(key)
  const dayEvents = events.filter((e) => e.time >= start && e.time < end)
  const invalid = dayEvents.some((e) => e.invalid)
  const clipped = segments.filter((s) => s.start < end && s.end > start).map((s) => ({ ...s, start: Math.max(start, s.start), end: Math.min(end, s.end) }))
  return { segments: clipped, events: dayEvents, invalid, minutes: invalid || (!clipped.length && !dayEvents.length) ? null : Math.floor(clipped.reduce((sum, s) => sum + s.end - s.start, 0) / 60000) }
}

export function duration(minutes: number | null): string {
  if (minutes === null) return '—'
  return `${Math.floor(minutes / 60)}h${String(minutes % 60).padStart(2, '0')}m`
}
