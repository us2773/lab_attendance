import test from 'node:test'
import assert from 'node:assert/strict'
import { listUsers, registerUser, submitAnalysis } from '../src/api/analysisClient.ts'

function respond(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

test('利用者一覧と登録はv2の契約を使う', async (t) => {
  const calls = []
  t.mock.method(globalThis, 'fetch', async (...args) => {
    calls.push(args)
    return calls.length === 1 ? respond({ users: [{ user_id: 'u1', name: '名前' }] }) : respond({ user_id: 'u2', name: '新規' }, 201)
  })
  assert.deepEqual(await listUsers(), [{ user_id: 'u1', name: '名前' }])
  assert.deepEqual(await registerUser('新規'), { user_id: 'u2', name: '新規' })
  assert.equal(calls[0][0], '/api/v2/users')
  assert.equal(calls[1][1].method, 'POST')
  assert.deepEqual(JSON.parse(calls[1][1].body), { name: '新規', allow_duplicate: false })
})

test('撮影データと形式を変換せずuser_idと撮影日時を付けて送る', async (t) => {
  let call
  t.mock.method(globalThis, 'fetch', async (...args) => { call = args; return respond({ status: 'succeeded', analysis_id: 'a1', result: null, measurement: null, error: null }) })
  const video = new Blob(['video'], { type: 'video/webm' })
  await submitAnalysis('user 1', '2026-12-22T07:00:00.000Z', video)
  const url = new URL(call[0], 'http://localhost')
  assert.equal(url.pathname, '/api/v2/analyses')
  assert.equal(url.searchParams.get('user_id'), 'user 1')
  assert.equal(url.searchParams.get('captured_at'), '2026-12-22T07:00:00.000Z')
  assert.equal(call[1].headers['Content-Type'], 'video/webm')
  assert.equal(call[1].body, video)
})

test('APIのエラーメッセージを利用者に返す', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => respond({ error: { code: 'UNSUPPORTED_MEDIA_TYPE', message: '動画形式に対応していません。' } }, 415))
  await assert.rejects(submitAnalysis('u', '2026-12-22T07:00:00Z', new Blob(['x'], { type: 'video/webm' })), /動画形式に対応していません/)
})

test('不正な利用者一覧は受け入れない', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => respond({ users: [{ name: 'IDなし' }] }))
  await assert.rejects(listUsers(), /応答が不正/)
})
