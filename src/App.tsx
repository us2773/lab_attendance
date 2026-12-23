import { useCallback, useEffect, useMemo, useState } from 'react'
import { loadAttendance } from './attendance/client'
import type { Measurement, User } from './attendance/client'
import { dayBounds, duration, localDay, summarize } from './attendance/model'
import './App.css'

const colors = ['#537b93', '#a77a57', '#808e68', '#a76e70', '#8a7b9c', '#b28f4e', '#668e89', '#a77e92']
const weekdays = ['日', '月', '火', '水', '木', '金', '土']
const timeLabel = (time: number) => new Date(time).toLocaleTimeString('ja-JP', { hour: '2-digit', minute: '2-digit', hour12: false })
const monthLabel = (date: Date) => `${date.getFullYear()}年 ${date.getMonth() + 1}月`

function App() {
  const [today] = useState(() => localDay(new Date()))
  const [date, setDate] = useState(today)
  const [month, setMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1))
  const [users, setUsers] = useState<User[]>([])
  const [records, setRecords] = useState<Record<string, Measurement[]>>({})
  const [userId, setUserId] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [tab, setTab] = useState<'timeline' | 'calendar'>('timeline')

  const refresh = useCallback(async () => {
    try {
      const data = await loadAttendance()
      setUsers(data.users); setRecords(data.records)
      setError('')
      setUserId((current) => data.users.some((user) => user.user_id === current) ? current : data.users[0]?.user_id ?? '')
    } catch (reason) { setUsers([]); setRecords({}); setError(reason instanceof Error ? reason.message : '記録を取得できませんでした') }
    finally { setLoading(false) }
  }, [])
  useEffect(() => {
    let active = true
    queueMicrotask(() => { if (active) void refresh() })
    return () => { active = false }
  }, [refresh])
  const retry = () => { setLoading(true); setError(''); void refresh() }

  const days = useMemo(() => {
    const first = new Date(month.getFullYear(), month.getMonth(), 1)
    const total = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()
    return [...Array<null>(first.getDay()).fill(null), ...Array.from({ length: total }, (_, i) => new Date(month.getFullYear(), month.getMonth(), i + 1))]
  }, [month])
  const selectedUser = users.find((u) => u.user_id === userId)
  const [dayStart, dayEnd] = dayBounds(date)
  const selectedDate = new Date(dayStart)
  const changeMonth = (delta: number) => setMonth((current) => new Date(current.getFullYear(), current.getMonth() + delta, 1))
  const changeDate = (delta: number) => {
    const next = new Date(dayStart); next.setDate(next.getDate() + delta)
    setDate(localDay(next)); setMonth(new Date(next.getFullYear(), next.getMonth(), 1))
  }
  const goToday = () => { const now = new Date(); setDate(localDay(now)); setMonth(new Date(now.getFullYear(), now.getMonth(), 1)) }

  return <div className="app-shell">
    <header className="topbar"><button className="refresh" onClick={retry} disabled={loading} aria-label="記録を更新">↻ <span>更新</span></button></header>
    <main className="page">
      <div className="page-heading"><h1>研究室在室チェック</h1></div>
      <div className="tabs" role="group" aria-label="表示切り替え"><button id="tab-timeline" aria-pressed={tab === 'timeline'} aria-controls="panel-timeline" onClick={() => setTab('timeline')}>タイムライン</button><button id="tab-calendar" aria-pressed={tab === 'calendar'} aria-controls="panel-calendar" onClick={() => setTab('calendar')}>カレンダー</button></div>
      {error && <div className="notice error" role="alert">{error}。APIの起動と接続設定を確認してください。 <button onClick={retry}>再試行</button></div>}
      {loading && <div className="notice" role="status">記録を読み込んでいます…</div>}
      {!loading && !error && users.length === 0 && <div className="notice">登録されている利用者はいません。</div>}
      <section className="section calendar-section" role="tabpanel" id="panel-calendar" aria-labelledby="tab-calendar" hidden={tab !== 'calendar'}>
        <div className="section-heading"><div><h2 id="calendar-title">カレンダー</h2></div><label className="user-select"><span>メンバー</span><select value={userId} onChange={(e) => setUserId(e.target.value)} disabled={!users.length} aria-label="カレンダーのメンバー">{users.length === 0 && <option value="">メンバーなし</option>}{users.map((user) => <option value={user.user_id} key={user.user_id}>{user.name}</option>)}</select></label></div>
        <div className="calendar-toolbar"><div className="period"><h3>{monthLabel(month)}</h3><span>{selectedUser?.name ?? 'メンバー未選択'}</span></div><div className="controls"><button onClick={() => changeMonth(-1)} aria-label="前の月">‹</button><button onClick={goToday}>今日</button><button onClick={() => changeMonth(1)} aria-label="次の月">›</button></div></div>
        <div className="calendar"><div className="weekdays">{weekdays.map((day) => <span key={day}>{day}</span>)}</div><div className="calendar-grid">{days.map((day, i) => {
          if (!day) return <div className="calendar-blank" key={`blank-${i}`} />
          const key = localDay(day), info = summarize(records[userId] ?? [], key)
          return <button className={`calendar-day ${key === date ? 'selected' : ''}`} key={key} onClick={() => setDate(key)} aria-label={`${key} ${info.invalid ? '記録に確認が必要' : duration(info.minutes)}`}><span className={`day-number ${key === today ? 'today' : ''}`}>{day.getDate()}</span>{info.invalid ? <span className="day-warning">要確認</span> : info.minutes !== null ? <span className="day-duration">{duration(info.minutes)}</span> : null}</button>
        })}</div></div>
        <div className="calendar-foot"><span><i className="legend-dot" />在室時間</span><span><i className="legend-dot warning-dot" />記録を要確認</span></div>
      </section>
      <section className="section timeline-section" role="tabpanel" id="panel-timeline" aria-labelledby="tab-timeline" hidden={tab !== 'timeline'}>
        <div className="section-heading"><div><h2 id="timeline-title">タイムライン</h2></div><div className="controls"><button onClick={() => changeDate(-1)} aria-label="前の日">‹</button><button onClick={goToday}>今日</button><button onClick={() => changeDate(1)} aria-label="次の日">›</button></div></div>
        <div className="timeline-date"><h3>{selectedDate.getFullYear()}年 {selectedDate.getMonth() + 1}月 {selectedDate.getDate()}日 <span>{weekdays[selectedDate.getDay()]}曜日</span></h3><span>00:00 — 24:00</span></div>
        <div className="timeline-scroll"><div className="timeline-table"><div className="timeline-header"><div>メンバー</div><div className="axis">{[0, 4, 8, 12, 16, 20, 24].map((hour) => <span key={hour} style={{ left: `${hour / 24 * 100}%` }}>{String(hour).padStart(2, '0')}:00</span>)}</div><div>在室時間</div></div>
          {users.map((user, index) => {
            const info = summarize(records[user.user_id] ?? [], date), color = colors[index % colors.length]
            return <div className="timeline-row" key={user.user_id}><div className="person"><span className="avatar" style={{ backgroundColor: color }}>{user.name.slice(0, 1)}</span><span className="person-name">{user.name}</span></div><div className="track">{[0, 4, 8, 12, 16, 20, 24].map((hour) => <span className="gridline" key={hour} style={{ left: `${hour / 24 * 100}%` }} />)}{info.segments.map((segment, i) => <span className="bar" key={i} title={`${timeLabel(segment.start)} – ${timeLabel(segment.end)}`} style={{ left: `${(segment.start - dayStart) / (dayEnd - dayStart) * 100}%`, width: `${(segment.end - segment.start) / (dayEnd - dayStart) * 100}%`, backgroundColor: color }} />)}{info.invalid && info.events.map((event, i) => <span className="event-marker" key={i} style={{ left: `${(event.time - dayStart) / (dayEnd - dayStart) * 100}%` }} title={`${timeLabel(event.time)} ${event.tag}？`}><span className="event-dot" /><span className="event-label">{event.tag}？</span></span>)}</div><div className={`total ${info.invalid ? 'needs-review' : ''}`}>{info.invalid ? '要確認' : duration(info.minutes)}</div></div>
          })}
          {!loading && !users.length && <div className="empty-row">表示できるメンバーがいません</div>}
        </div></div>
      </section>
    </main>
  </div>
}
export default App
