import { useHealthCheck } from '../hooks/useHealthCheck'

export function HealthCheck() {
  const { state, check } = useHealthCheck()
  const messages = {
    idle: 'ボタンを押して接続を確認してください。',
    checking: '接続を確認しています。',
    success: 'APIに接続できました。',
    error: '接続を確認できませんでした。APIと接続先の設定を確認してください。',
  }

  return (
    <section aria-label="APIの疎通確認">
      <button type="button" className="counter" onClick={check} disabled={state === 'checking'}>
        接続を確認
      </button>
      <p role="status">{messages[state]}</p>
    </section>
  )
}
