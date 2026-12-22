import test from 'node:test'
import assert from 'node:assert/strict'
import { summarize, duration } from '../src/attendance/model.ts'
import { loadAttendance } from '../src/attendance/client.ts'

const event = (id, time, tag) => ({ measurement_id: id, captured_at: `2026-12-${time}+09:00`, tag })

test('外出を除いて在室時間を集計する', () => {
  const records = [event('1','23T09:00:00','入室'), event('2','23T12:00:00','外出'), event('3','23T13:00:00','戻り'), event('4','23T16:05:00','退室')]
  const day = summarize(records, '2026-12-23')
  assert.equal(duration(day.minutes), '6h05m')
  assert.equal(day.segments.length, 2)
})

test('日をまたぐ区間を日別に分割する', () => {
  const records = [event('1','22T23:00:00','入室'), event('2','23T02:30:00','退室')]
  assert.equal(summarize(records, '2026-12-22').minutes, 60)
  assert.equal(summarize(records, '2026-12-23').minutes, 150)
})

test('退室が連続する日は帯を出さず全記録を点で表示できる', () => {
  const records = [event('1','23T09:00:00','入室'), event('2','23T10:00:00','退室'), event('3','23T11:00:00','退室')]
  const day = summarize(records, '2026-12-23')
  assert.equal(day.invalid, true)
  assert.deepEqual(day.segments, [])
  assert.equal(day.minutes, null)
  assert.equal(day.events.length, 3)
})

test('未退室や対応のない戻りは推測せず要確認、無関係なタグは無視', () => {
  assert.equal(summarize([event('1','23T09:00:00','入室')], '2026-12-23').invalid, true)
  assert.equal(summarize([event('1','23T09:00:00','戻り')], '2026-12-23').invalid, true)
  const day = summarize([event('1','23T09:00:00','その他')], '2026-12-23')
  assert.equal(day.minutes, null)
  assert.equal(day.invalid, false)
})

const response = (body) => new Response(JSON.stringify(body), { status: 200 })
test('v3の利用者一覧と各利用者の履歴を読み取る', async (t) => {
  const calls = []
  t.mock.method(globalThis, 'fetch', async (url) => { calls.push(url); return calls.length === 1 ? response({ users: [{ user_id: 'a/b', name: '名前' }] }) : response({ measurements: [{ measurement_id: '1', captured_at: '2026-12-23T09:00:00+09:00', tag: '入室' }], baseline_measurement_id: null }) })
  const data = await loadAttendance()
  assert.deepEqual(calls, ['/api/v3/users', '/api/v3/users/a%2Fb/measurements'])
  assert.equal(data.records['a/b'][0].tag, '入室')
})

test('不正な履歴は空の記録として扱わずエラーにする', async (t) => {
  let call = 0
  t.mock.method(globalThis, 'fetch', async () => ++call === 1 ? response({ users: [{ user_id: 'u', name: '名前' }] }) : response({ measurements: [{ measurement_id: '1', captured_at: 'invalid', tag: '入室' }] }))
  await assert.rejects(loadAttendance(), /記録を読み取れませんでした/)
})
