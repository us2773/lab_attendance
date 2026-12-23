import { useEffect, useRef, useState } from 'react'
import { listUsers, registerUser, submitAnalysis } from '../api/analysisClient'
import type { Analysis, User } from '../api/analysisClient'

type Phase = 'idle' | 'starting' | 'recording' | 'analyzing'
const messageOf = (error: unknown) => error instanceof Error ? error.message : '操作に失敗しました。'

export function VideoAnalysis() {
  const [users, setUsers] = useState<User[]>([])
  const [userId, setUserId] = useState('')
  const [name, setName] = useState('')
  const [loadingUsers, setLoadingUsers] = useState(false)
  const [phase, setPhase] = useState<Phase>('idle')
  const [message, setMessage] = useState('')
  const [result, setResult] = useState<Analysis | null>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const recorderRef = useRef<MediaRecorder | null>(null)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const lockedRef = useRef(false)
  const mountedRef = useRef(false)
  const busy = phase !== 'idle' || loadingUsers

  useEffect(() => {
    mountedRef.current = true
    listUsers().then((items) => { if (mountedRef.current) setUsers(items) })
      .catch((error: unknown) => { if (mountedRef.current) setMessage(messageOf(error)) })
    return () => {
      mountedRef.current = false
      if (timerRef.current) clearTimeout(timerRef.current)
      if (recorderRef.current && recorderRef.current.state !== 'inactive') recorderRef.current.stop()
      streamRef.current?.getTracks().forEach((track) => track.stop())
    }
  }, [])

  async function refreshUsers() {
    setLoadingUsers(true)
    setMessage('')
    try { setUsers(await listUsers()) } catch (error) { setMessage(messageOf(error)) }
    finally { setLoadingUsers(false) }
  }

  async function addUser(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const trimmed = name.trim()
    if (!trimmed || lockedRef.current) return
    lockedRef.current = true
    setLoadingUsers(true)
    setMessage('')
    try {
      const user = await registerUser(trimmed)
      setUsers((items) => [...items, user])
      setUserId(user.user_id)
      setName('')
      setMessage('利用者を登録しました。')
    } catch (error) { setMessage(messageOf(error)) }
    finally { lockedRef.current = false; setLoadingUsers(false) }
  }

  async function capture() {
    if (!userId || lockedRef.current) return
    lockedRef.current = true
    setPhase('starting')
    setResult(null)
    setMessage('カメラを準備しています。')
    let stream: MediaStream | null = null
    try {
      if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
        throw new Error('この環境ではカメラ撮影を利用できません。HTTPSまたはlocalhostで開いてください。')
      }
      stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false })
      if (!mountedRef.current) { stream.getTracks().forEach((track) => track.stop()); return }
      streamRef.current = stream
      if (videoRef.current) videoRef.current.srcObject = stream
      const recorder = new MediaRecorder(stream)
      recorderRef.current = recorder
      const chunks: BlobPart[] = []
      let recordingError = false
      let recordingComplete = false
      recorder.ondataavailable = (event) => { if (event.data.size) chunks.push(event.data) }
      recorder.onerror = () => { recordingError = true }
      recorder.onstop = async () => {
        if (timerRef.current) clearTimeout(timerRef.current)
        stream?.getTracks().forEach((track) => track.stop())
        streamRef.current = null
        recorderRef.current = null
        if (videoRef.current) videoRef.current.srcObject = null
        if (!mountedRef.current) return
        if (recordingError || !recordingComplete || chunks.length === 0) {
          setMessage('撮影に失敗しました。もう一度お試しください。')
          setPhase('idle')
          lockedRef.current = false
          return
        }
        setPhase('analyzing')
        setMessage('動画を送信して分析しています。')
        try {
          const response = await submitAnalysis(userId, capturedAt, new Blob(chunks, { type: recorder.mimeType }))
          if (!mountedRef.current) return
          setResult(response)
          setMessage(response.status === 'succeeded' ? '分析が完了しました。'
            : response.status === 'partial' ? '一部の特徴量を取得できませんでした。' : '分析に失敗しました。')
        } catch (error) { if (mountedRef.current) setMessage(messageOf(error)) }
        finally { if (mountedRef.current) { setPhase('idle'); lockedRef.current = false } }
      }
      const capturedAt = new Date().toISOString()
      recorder.start()
      setPhase('recording')
      setMessage('5秒間撮影しています。')
      timerRef.current = setTimeout(() => {
        if (recorder.state !== 'inactive') { recordingComplete = true; recorder.stop() }
      }, 5000)
    } catch (error) {
      stream?.getTracks().forEach((track) => track.stop())
      streamRef.current = null
      recorderRef.current = null
      if (videoRef.current) videoRef.current.srcObject = null
      if (mountedRef.current) { setMessage(messageOf(error)); setPhase('idle') }
      lockedRef.current = false
    }
  }

  return (
    <section className="analysis" aria-label="動画分析">
      <h2>動画分析</h2>
      <div className="row">
        <label htmlFor="user">利用者</label>
        <select id="user" value={userId} disabled={busy} onChange={(event) => setUserId(event.target.value)}>
          <option value="">選択してください</option>
          {users.map((user) => <option key={user.user_id} value={user.user_id}>{user.name} ({user.user_id.slice(0, 8)})</option>)}
        </select>
        <button type="button" disabled={busy} onClick={refreshUsers}>一覧を更新</button>
      </div>
      <form className="row" onSubmit={addUser}>
        <label htmlFor="name">新しい利用者</label>
        <input id="name" value={name} maxLength={100} disabled={busy} onChange={(event) => setName(event.target.value)} />
        <button type="submit" disabled={busy || !name.trim()}>登録</button>
      </form>
      <video ref={videoRef} autoPlay muted playsInline aria-label="撮影中の映像" />
      <button type="button" disabled={busy || !userId} onClick={capture}>5秒間撮影して分析</button>
      <p role="status">{message}</p>
      {result && <div className="result">
        <h3>分析結果：{result.status}</h3>
        <p>分析ID：{result.analysis_id}</p>
        {result.measurement && <p>測定ID：{result.measurement.measurement_id}</p>}
        {result.error && <p>{result.error.message}（{result.error.code}）</p>}
        {result.result && <ul>{result.result.features.map((feature) => <li key={feature.id}>{feature.label}：{feature.value ?? '取得できませんでした'}</li>)}</ul>}
      </div>}
    </section>
  )
}
