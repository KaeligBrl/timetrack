import { useRef, useState } from 'react'
import type { TaskPerson } from '../lib/api'

/** Texte modifiable en place. */
export function EditText({ value, onSave, list, strong }: { value: string | null; onSave: (v: string) => void; list?: string; strong?: boolean }) {
  const [editing, setEditing] = useState(false)
  const done = useRef(false)
  if (!editing) return <button className="cell-text" style={strong ? { fontWeight: 600 } : undefined} onClick={() => { done.current = false; setEditing(true) }}>{value || <span style={{ opacity: 0.4 }}>—</span>}</button>
  const finish = (v: string | null) => { if (done.current) return; done.current = true; setEditing(false); if (v !== null && v.trim() !== (value ?? '')) onSave(v.trim()) }
  return <input className="input cell-input" autoFocus list={list} defaultValue={value ?? ''}
    onBlur={e => finish(e.target.value)}
    onKeyDown={e => { if (e.key === 'Enter') finish((e.target as HTMLInputElement).value); if (e.key === 'Escape') finish(null) }} />
}

/** Pastilles d'équipe + menu à cocher. */
export function TeamCell({ ids, team, onChange }: { ids: string[]; team: TaskPerson[]; onChange: (ids: string[]) => void }) {
  const [open, setOpen] = useState(false)
  const byId = new Map(team.map(p => [p.id, p]))
  return (
    <div className="rel">
      <button className="cell-team" onClick={() => setOpen(!open)}>
        {ids.length === 0 && <span className="muted tiny-11">+ Ajouter</span>}
        {ids.map(id => { const p = byId.get(id); return <span key={id} className="team-chip"><span className="dot8" style={{ background: p?.color ?? '#94a3b8' }} />{p?.name.split(' ')[0] ?? '?'}</span> })}
      </button>
      {open && (
        <div className="mention-menu" onMouseLeave={() => setOpen(false)}>
          {team.map(p => (
            <label key={p.id} className="mention-item">
              <input type="checkbox" checked={ids.includes(p.id)} onChange={() => onChange(ids.includes(p.id) ? ids.filter(x => x !== p.id) : [...ids, p.id])} />
              <span className="dot8" style={{ background: p.color ?? '#94a3b8' }} /> {p.name}
            </label>
          ))}
        </div>
      )}
    </div>
  )
}

/** Supprimer avec confirmation. */
export function DeleteCell({ onDelete }: { onDelete: () => void }) {
  const [c, setC] = useState(false)
  return c
    ? <span className="row gap6 tiny-11"><span className="text-red">Supprimer ?</span><button className="link-accent" onClick={() => { setC(false); onDelete() }}>Oui</button><button className="link-muted" onClick={() => setC(false)}>Non</button></span>
    : <button className="icon-btn muted" title="Supprimer" onClick={() => setC(true)}>✕</button>
}
