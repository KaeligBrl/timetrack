import { personChipStyle } from '../lib/tasks'
import { useRef, useState } from 'react'
import { PersonDot } from './ui'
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
  // Ouvre le menu vers le haut s'il n'y a pas la place en dessous (dernières lignes du tableau)
  const [pos, setPos] = useState<{ left: number; top?: number; bottom?: number }>({ left: 0 })
  const byId = new Map(team.map(p => [p.id, p]))
  return (
    <div className="rel">
      <button className="cell-team" onClick={e => { const r = e.currentTarget.getBoundingClientRect(); const below = window.innerHeight - r.bottom; const up = below < 60 + team.length * 34 && r.top > below; setPos(up ? { left: r.left, bottom: window.innerHeight - r.top + 4 } : { left: r.left, top: r.bottom + 4 }); setOpen(!open) }}>
        {ids.length === 0 && <span className="muted tiny-11">+ Ajouter</span>}
        {ids.map(id => { const p = byId.get(id); return <span key={id} className="team-chip" style={personChipStyle(p?.color)}><PersonDot id={id} name={p?.name} color={p?.color} />{p?.name.split(' ')[0] ?? '?'}</span> })}
        {ids.length > 0 && <span className="team-plus" title="Ajouter ou retirer des personnes">+</span>}
      </button>
      {open && (
        <div className="mention-menu" style={{ position: 'fixed', zIndex: 80, maxHeight: '60vh', overflowY: 'auto', right: 'auto', left: pos.left, top: pos.top ?? 'auto', bottom: pos.bottom ?? 'auto' }} onMouseLeave={() => setOpen(false)}>
          <div className="muted tiny-11" style={{ padding: '4px 8px' }}>Coche une ou plusieurs personnes</div>
          {team.map(p => (
            <label key={p.id} className="mention-item">
              <input type="checkbox" checked={ids.includes(p.id)} onChange={() => onChange(ids.includes(p.id) ? ids.filter(x => x !== p.id) : [...ids, p.id])} />
              <PersonDot id={p.id} name={p.name} color={p.color} size={20} /> {p.name}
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

/** En-tête de colonne triable (▲ / ▼ / ↕). */
export function SortTh<K extends string>({ label, k, sort, onSort }: { label: string; k: K; sort: { key: K; dir: 'asc' | 'desc' } | null; onSort: (k: K) => void }) {
  const on = sort?.key === k
  return (
    <th>
      <button className="th-sort" style={on ? { color: 'var(--text)' } : undefined} onClick={() => onSort(k)} title="Trier (re-cliquer pour inverser, puis revenir à l’ordre par défaut)">
        {label} <span style={{ opacity: on ? 1 : 0.3 }}>{on ? (sort!.dir === 'asc' ? '▲' : '▼') : '↕'}</span>
      </button>
    </th>
  )
}

/** Tri mémorisé sur cet ordinateur. */
export function useColSort<K extends string>(storageKey: string) {
  const [sort, setSort] = useState<{ key: K; dir: 'asc' | 'desc' } | null>(() => { try { const v = localStorage.getItem(storageKey); return v ? JSON.parse(v) : null } catch { return null } })
  const change = (k: K) => setSort(cur => {
    const n = !cur || cur.key !== k ? { key: k, dir: 'asc' as const } : cur.dir === 'asc' ? { key: k, dir: 'desc' as const } : null
    try { localStorage.setItem(storageKey, JSON.stringify(n)) } catch { /* */ }
    return n
  })
  return [sort, change] as const
}
