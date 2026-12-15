'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { getBranchHistoryAction, type BranchHistoryEntry } from '@/app/(app)/clients/[id]/actions'
import { updateCalendarEntryAction } from '@/app/(app)/calendar/actions'
import { formatSeconds } from '@/lib/utils'

const pad = (n: number) => String(n).padStart(2, '0')
/** ISO → valeur d'un <input type="datetime-local"> en heure locale. */
function toLocalInput(iso: string): string {
  const d = new Date(iso)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}
const fmt = (iso: string) => new Date(iso).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
const fmtTime = (iso: string) => new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
const sameDay = (a: string, b: string) => new Date(a).toDateString() === new Date(b).toDateString()

export function BranchHistory({ branchId }: { branchId: string }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [entries, setEntries] = useState<BranchHistoryEntry[] | null>(null)
  const [me, setMe] = useState<string | null>(null)
  const [editing, setEditing] = useState<string | null>(null)
  const [start, setStart] = useState('')
  const [end, setEnd] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function load() {
    const r = await getBranchHistoryAction(branchId)
    setEntries(r.entries)
    setMe(r.me)
  }
  useEffect(() => { if (open && entries === null) load() }, [open]) // eslint-disable-line react-hooks/exhaustive-deps

  async function save(id: string) {
    setSaving(true)
    setError(null)
    const r = await updateCalendarEntryAction(id, new Date(start).toISOString(), new Date(end).toISOString())
    setSaving(false)
    if ('error' in r) { setError(r.error); return }
    setEditing(null)
    await load()
    router.refresh()
  }

  return (
    <div className="border-t pt-2 space-y-1.5">
      <button type="button" onClick={() => setOpen(o => !o)} aria-expanded={open}
        className="block text-left text-xs font-medium text-muted-foreground hover:text-foreground">
        {open ? '▾' : '▸'} Historique{entries ? ` · ${entries.length}` : ''}
      </button>
      {open && (
        entries === null ? <p className="text-xs text-muted-foreground">Chargement…</p>
        : entries.length === 0 ? <p className="text-xs text-muted-foreground">Aucune session enregistrée</p>
        : (
          <ul className="max-h-72 space-y-1 overflow-y-auto text-xs">
            {entries.map((e) => {
              const secs = Math.max(0, Math.round((new Date(e.ended_at).getTime() - new Date(e.started_at).getTime()) / 1000))
              return editing === e.id ? (
                <li key={e.id} className="space-y-1 rounded border p-1.5">
                  <div className="flex flex-wrap items-center gap-1">
                    <span className="text-muted-foreground">Début</span>
                    <input type="datetime-local" value={start} onChange={(ev) => setStart(ev.target.value)} className="h-7 rounded border bg-transparent px-1" />
                    <span className="text-muted-foreground">Fin</span>
                    <input type="datetime-local" value={end} onChange={(ev) => setEnd(ev.target.value)} className="h-7 rounded border bg-transparent px-1" />
                  </div>
                  <div className="flex gap-2">
                    <button type="button" disabled={saving} onClick={() => save(e.id)} className="font-medium text-primary hover:underline">Enregistrer</button>
                    <button type="button" onClick={() => { setEditing(null); setError(null) }} className="text-muted-foreground hover:text-foreground">Annuler</button>
                  </div>
                  {error && <p className="text-destructive">{error}</p>}
                </li>
              ) : (
                <li key={e.id} className="group flex items-center gap-2">
                  <span className="text-muted-foreground">{fmt(e.started_at)} → {sameDay(e.started_at, e.ended_at) ? fmtTime(e.ended_at) : fmt(e.ended_at)}</span>
                  <span className="truncate">{e.user_name}</span>
                  <span className="ml-auto font-mono">{formatSeconds(secs)}</span>
                  {e.user_id === me && (
                    <button type="button" title="Modifier les dates"
                      onClick={() => { setEditing(e.id); setStart(toLocalInput(e.started_at)); setEnd(toLocalInput(e.ended_at)); setError(null) }}
                      className="text-muted-foreground hover:text-foreground">Modifier</button>
                  )}
                </li>
              )
            })}
          </ul>
        )
      )}
    </div>
  )
}
