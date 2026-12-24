'use client'
import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createBrowserClient } from '@/lib/supabase/client'
import { formatClock } from '@/lib/ai-connector'

/** « 🤖 Temps passé par l'IA » en direct : vérifie toutes les 10 s si Claude travaille, compte chaque seconde. */
export function AiLive({ branchId, baseSeconds }: { branchId: string; baseSeconds: number }) {
  const router = useRouter()
  const [since, setSince] = useState<number | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const wasRunning = useRef(false)

  useEffect(() => {
    let alive = true
    async function poll() {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data } = await (createBrowserClient() as any).from('ai_open').select('since').eq('branch_id', branchId)
      if (!alive) return
      const rows = (data ?? []) as { since: string }[]
      const first = rows.length ? Math.min(...rows.map((r) => new Date(r.since).getTime())) : null
      setSince(first)
      if (wasRunning.current && first === null) router.refresh() // le temps vient d'être enregistré
      wasRunning.current = first !== null
    }
    void poll()
    const id = setInterval(poll, 10_000)
    return () => { alive = false; clearInterval(id) }
  }, [branchId, router])

  useEffect(() => {
    if (since === null) return
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [since])

  const live = since !== null ? (now - since) / 1000 : 0
  return (
    <span className="inline-flex items-center gap-1.5">
      🤖 Temps passé par l&apos;IA : <span className="font-mono tabular-nums">{formatClock(baseSeconds + live)}</span>
      {since !== null && (
        <span className="inline-flex items-center gap-1 text-emerald-600" title="Claude travaille en ce moment">
          <span aria-hidden className="inline-block size-2 animate-pulse rounded-full bg-emerald-500" />en direct
        </span>
      )}
    </span>
  )
}
