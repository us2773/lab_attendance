import { useState } from 'react'
import { checkHealth } from '../api/healthClient'

type HealthState = 'idle' | 'checking' | 'success' | 'error'

export function useHealthCheck() {
  const [state, setState] = useState<HealthState>('idle')

  async function check() {
    setState('checking')
    try {
      await checkHealth()
      setState('success')
    } catch {
      setState('error')
    }
  }

  return { state, check }
}
