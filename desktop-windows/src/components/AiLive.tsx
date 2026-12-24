import { useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'
import { formatClock } from '../lib/ai-connector'

/** « 🤖 Temps passé par l'IA » en direct : vérifie toutes les 10 s si Claude travaille, compte chaque seconde. */
export default function AiLive({ branchId, baseSeconds, onStopped }: { branchId: string; baseSeconds: number; onStopped: () => Promise<void> }) {
  const [since, setSince] = useState<number | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const wasRunning = useRef(false)
  const stopped = useRef(onStopped)
  stopped.current = onStopped

  useEffect(() => {
    let alive = true
    async function poll() {
      // ai_live clôt aussi les périodes abandonnées (15 min sans signe de vie de Claude).
      const { data, error } = await supabase.rpc('ai_live', { p_branch_id: branchId })
      if (!alive || error) return
      const first = data ? new Date(data as string).getTime() : null
      setSince(first)
      if (wasRunning.current && first === null) void stopped.current()
      wasRunning.current = first !== null
    }
    void poll()
    const id = setInterval(poll, 10_000)
    return () => { alive = false; clearInterval(id) }
  }, [branchId])

  useEffect(() => {
    if (since === null) return
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [since])

  const live = since !== null ? (now - since) / 1000 : 0
  return (
    <span className="row gap6">
      🤖 Temps passé par l'IA : <span className="mono">{formatClock(baseSeconds + live)}</span>
      {since !== null && (
        <span className="row gap6" style={{ color: '#059669' }} title="Claude travaille en ce moment">
          <span aria-hidden className="ai-pulse" style={{ width: 8, height: 8, borderRadius: 4, background: '#10b981' }} />en direct
        </span>
      )}
    </span>
  )
}
