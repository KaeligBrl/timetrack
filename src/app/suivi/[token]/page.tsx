import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { createServerClient } from '@/lib/supabase/server'
import { formatAlloc, HOURS_PER_DAY } from '@/lib/days'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'Suivi de projet', robots: { index: false, follow: false } }

type Shared = {
  name: string
  status: string
  client: string | null
  branches: { name: string; status: string; due_date: string | null; allocated_hours: number; logged_seconds: number }[]
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export default async function SharedProjectPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  if (!UUID.test(token)) notFound()
  const supabase = await createServerClient()
  const rpc = supabase.rpc as unknown as (fn: string, args: Record<string, unknown>) => Promise<{ data: Shared | null; error: unknown }>
  const { data } = await rpc.call(supabase, 'get_shared_project', { p_token: token })
  if (!data) notFound()

  const alloc = data.branches.reduce((s, b) => s + Number(b.allocated_hours), 0)
  const logged = data.branches.reduce((s, b) => s + Number(b.logged_seconds), 0) / 3600
  const done = data.branches.filter((b) => b.status === 'completed').length
  const pct = alloc > 0 ? Math.min(100, Math.round((logged / alloc) * 100)) : 0
  const dateFmt = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })

  return (
    <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <p className="text-xs font-semibold uppercase tracking-wider text-teal-600">Suivi de projet{data.client ? ` · ${data.client}` : ''}</p>
      <h1 className="mt-1 text-3xl font-bold">{data.name}</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        {data.status === 'completed' ? 'Projet terminé' : 'Projet en cours'} · {done} / {data.branches.length} tâche{data.branches.length > 1 ? 's' : ''} terminée{done > 1 ? 's' : ''}
      </p>

      <div className="mt-6 rounded-xl border p-5">
        <div className="flex items-baseline justify-between">
          <span className="text-sm font-medium">Avancement global</span>
          <span className="text-2xl font-bold">{pct} %</span>
        </div>
        <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-muted">
          <div className="h-full rounded-full bg-teal-600" style={{ width: `${pct}%` }} />
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          {(Math.round((logged / HOURS_PER_DAY) * 10) / 10).toLocaleString('fr-FR')} j réalisés sur {(Math.round((alloc / HOURS_PER_DAY) * 10) / 10).toLocaleString('fr-FR')} j prévus
        </p>
      </div>

      <ul className="mt-6 divide-y rounded-xl border">
        {data.branches.map((b, i) => {
          const p = b.allocated_hours > 0 ? Math.min(100, Math.round((b.logged_seconds / 3600 / b.allocated_hours) * 100)) : 0
          const isDone = b.status === 'completed'
          return (
            <li key={i} className="p-4">
              <div className="flex items-center gap-3">
                <span className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] ${isDone ? 'bg-teal-600 text-white' : 'border'}`}>{isDone ? '✓' : ''}</span>
                <span className="font-medium">{b.name}</span>
                <span className="ml-auto text-xs text-muted-foreground">
                  {b.due_date ? `Échéance ${dateFmt.format(new Date(b.due_date + 'T00:00:00'))} · ` : ''}{isDone ? 'Terminée' : `${p} %`}
                </span>
              </div>
              {!isDone && (
                <div className="ml-8 mt-2 h-1.5 overflow-hidden rounded-full bg-muted">
                  <div className="h-full rounded-full bg-teal-500" style={{ width: `${p}%` }} />
                </div>
              )}
              <p className="ml-8 mt-1 text-[11px] text-muted-foreground">Prévu : {formatAlloc(Number(b.allocated_hours))}</p>
            </li>
          )
        })}
      </ul>
      <p className="mt-8 text-center text-xs text-muted-foreground">Page de suivi en lecture seule · SheTime</p>
    </main>
  )
}
