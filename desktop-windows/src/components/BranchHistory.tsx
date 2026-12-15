import { useEffect, useState } from 'react'
import * as api from '../lib/api'
import type { BranchHistoryEntry } from '../lib/api'
import { formatDuration } from '../lib/types'

const pad = (n: number) => String(n).padStart(2, '0')
function toLocalInput(iso: string): string {
  const d = new Date(iso)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}
const fmt = (iso: string) => new Date(iso).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
const fmtTime = (iso: string) => new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
const sameDay = (a: string, b: string) => new Date(a).toDateString() === new Date(b).toDateString()

export default function BranchHistory({ branchId, onChanged }: { branchId: string; onChanged: () => Promise<void> }) {
  const [open, setOpen] = useState(false)
  const [entries, setEntries] = useState<BranchHistoryEntry[] | null>(null)
  const [me, setMe] = useState<string | null>(null)
  const [editing, setEditing] = useState<string | null>(null)
  const [start, setStart] = useState('')
  const [end, setEnd] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function load() {
    const [rows, uid] = await Promise.all([api.getBranchHistory(branchId), api.getUserId()])
    setEntries(rows)
    setMe(uid)
  }
  useEffect(() => { if (open && entries === null) load().catch(() => setEntries([])) }, [open]) // eslint-disable-line react-hooks/exhaustive-deps

  async function save(id: string) {
    const s = new Date(start), e = new Date(end)
    if (!(e > s)) { setError('La fin doit être après le début.'); return }
    setSaving(true)
    setError(null)
    try {
      await api.updateTimeEntryRange(id, s, e)
      setEditing(null)
      await load()
      await onChanged()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Modification impossible.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="stack6">
      <div className="divider" />
      <button className="link-muted strong tiny-11" style={{ alignSelf: "flex-start", textAlign: "left" }} onClick={() => setOpen(o => !o)} aria-expanded={open}>
        {open ? '▾' : '▸'} Historique{entries ? ` · ${entries.length}` : ''}
      </button>
      {open && (entries === null ? <span className="muted tiny-11">Chargement…</span>
        : entries.length === 0 ? <span className="muted tiny-11">Aucune session enregistrée</span>
        : (
          <div className="stack3 branch-history">
            {entries.map(e => {
              const secs = Math.max(0, Math.round((new Date(e.ended_at).getTime() - new Date(e.started_at).getTime()) / 1000))
              return editing === e.id ? (
                <div key={e.id} className="stack6 branch-history-edit">
                  <div className="row gap6 wrap">
                    <span className="muted tiny-11">Début</span>
                    <input type="datetime-local" className="input" value={start} onChange={ev => setStart(ev.target.value)} />
                    <span className="muted tiny-11">Fin</span>
                    <input type="datetime-local" className="input" value={end} onChange={ev => setEnd(ev.target.value)} />
                  </div>
                  <div className="row gap8">
                    <button className="link-accent" disabled={saving} onClick={() => save(e.id)}>Enregistrer</button>
                    <button className="link-muted" onClick={() => { setEditing(null); setError(null) }}>Annuler</button>
                  </div>
                  {error && <span className="text-red tiny-11">{error}</span>}
                </div>
              ) : (
                <div key={e.id} className="row gap8 tiny-11">
                  <span className="muted">{fmt(e.started_at)} → {sameDay(e.started_at, e.ended_at) ? fmtTime(e.ended_at) : fmt(e.ended_at)}</span>
                  <span>{e.user_name}</span>
                  <div className="spacer" />
                  <span className="mono strong">{formatDuration(secs)}</span>
                  {e.user_id === me && (
                    <button className="link-muted" title="Modifier les dates"
                      onClick={() => { setEditing(e.id); setStart(toLocalInput(e.started_at)); setEnd(toLocalInput(e.ended_at)); setError(null) }}>Modifier</button>
                  )}
                </div>
              )
            })}
          </div>
        ))}
    </div>
  )
}
