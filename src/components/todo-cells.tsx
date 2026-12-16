'use client'
import { personChipStyle } from '@/lib/tasks'
import { PersonDot } from '@/components/avatars-context'
import { useEffect, useRef, useState } from 'react'
import type { Person } from '@/lib/tasks-data'

/** Texte modifiable en place (clic → champ ; Entrée/blur enregistre, Échap annule). */
export function EditText({ value, onSave, placeholder = '—', list, className = '' }: {
  value: string | null; onSave: (v: string) => void; placeholder?: string; list?: string; className?: string
}) {
  const [editing, setEditing] = useState(false)
  const done = useRef(false)
  if (!editing) {
    return <button type="button" onClick={() => { done.current = false; setEditing(true) }} className={`w-full min-h-7 text-left hover:underline ${className}`}>
      {value || <span className="opacity-40">{placeholder}</span>}
    </button>
  }
  const finish = (v: string | null) => { if (done.current) return; done.current = true; setEditing(false); if (v !== null && v.trim() !== (value ?? '')) onSave(v.trim()) }
  return <input autoFocus list={list} defaultValue={value ?? ''} className="h-7 w-full rounded-md border bg-transparent px-2 text-sm"
    onBlur={(e) => finish(e.target.value)}
    onKeyDown={(e) => { if (e.key === 'Enter') finish((e.target as HTMLInputElement).value); if (e.key === 'Escape') finish(null) }} />
}

/** Pastilles d'équipe + menu à cocher. */
export function TeamCell({ ids, team, onChange }: { ids: string[]; team: Person[]; onChange: (ids: string[]) => void }) {
  const [open, setOpen] = useState(false)
  // Ouvre le menu vers le haut s'il n'y a pas la place en dessous (dernières lignes du tableau)
  const [pos, setPos] = useState<{ left: number; top?: number; bottom?: number }>({ left: 0 })
  const byId = new Map(team.map((p) => [p.id, p]))
  return (
    <div className="relative">
      <button type="button" onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); const below = window.innerHeight - r.bottom; const up = below < 60 + team.length * 34 && r.top > below; setPos(up ? { left: r.left, bottom: window.innerHeight - r.top + 4 } : { left: r.left, top: r.bottom + 4 }); setOpen(!open) }} className="flex min-h-7 flex-wrap items-center gap-1 text-left">
        {ids.length === 0 && <span className="text-xs text-muted-foreground">+ Ajouter</span>}
        {ids.map((id) => {
          const p = byId.get(id)
          return <span key={id} className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-xs" style={personChipStyle(p?.color)}>
            <PersonDot id={id} name={p?.name} color={p?.color} />{p?.name.split(' ')[0] ?? '?'}
          </span>
        })}
        {ids.length > 0 && <span title="Ajouter ou retirer des personnes" className="inline-flex h-5 w-5 items-center justify-center rounded-full border text-xs text-muted-foreground hover:bg-muted">+</span>}
      </button>
      {open && (
        <div className="fixed z-[80] max-h-[60vh] min-w-[200px] overflow-y-auto rounded-md border bg-popover p-1 shadow-lg" style={pos} onMouseLeave={() => setOpen(false)}>
          <p className="px-2 py-1 text-[11px] text-muted-foreground">Coche une ou plusieurs personnes</p>
          {team.map((p) => (
            <label key={p.id} className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-sm hover:bg-muted">
              <input type="checkbox" checked={ids.includes(p.id)} onChange={() => onChange(ids.includes(p.id) ? ids.filter((x) => x !== p.id) : [...ids, p.id])} />
              <PersonDot id={p.id} name={p.name} color={p.color} size={20} />{p.name}
            </label>
          ))}
        </div>
      )}
    </div>
  )
}

/** Bouton supprimer avec confirmation. */
export function DeleteCell({ onDelete }: { onDelete: () => void }) {
  const [c, setC] = useState(false)
  return c ? (
    <span className="flex items-center gap-2 whitespace-nowrap text-xs">
      <span className="text-destructive">Supprimer ?</span>
      <button type="button" className="font-medium text-destructive hover:underline" onClick={() => { setC(false); onDelete() }}>Oui</button>
      <button type="button" className="text-muted-foreground hover:underline" onClick={() => setC(false)}>Non</button>
    </span>
  ) : <button type="button" title="Supprimer" onClick={() => setC(true)} className="text-muted-foreground hover:text-destructive">✕</button>
}

export function fd(table: string, op: string, id: string | null, data: Record<string, unknown> = {}) {
  const f = new FormData()
  f.set('table', table); f.set('op', op); f.set('data', JSON.stringify(data))
  if (id) f.set('id', id)
  return f
}

/** En-tête de colonne triable (▲ / ▼ / ↕). */
export function SortTh<K extends string>({ label, k, sort, onSort, className = 'px-3' }: { className?: string; label: string; k: K; sort: { key: K; dir: 'asc' | 'desc' } | null; onSort: (k: K) => void }) {
  const on = sort?.key === k
  return (
    <th className={`py-2 font-medium ${className}`} aria-sort={on ? (sort!.dir === 'asc' ? 'ascending' : 'descending') : undefined}>
      <button type="button" onClick={() => onSort(k)} title="Trier (re-cliquer pour inverser, puis revenir à l’ordre par défaut)"
        className={`inline-flex items-center gap-1 whitespace-nowrap hover:text-foreground ${on ? 'text-foreground' : ''}`}>
        {label}<span className={on ? '' : 'opacity-30'}>{on ? (sort!.dir === 'asc' ? '▲' : '▼') : '↕'}</span>
      </button>
    </th>
  )
}

/** Tri mémorisé dans ce navigateur. */
export function useColSort<K extends string>(storageKey: string) {
  const [sort, setSort] = useState<{ key: K; dir: 'asc' | 'desc' } | null>(null)
  useEffect(() => { try { const v = localStorage.getItem(storageKey); if (v) setSort(JSON.parse(v)) } catch { /* */ } }, [storageKey])
  const change = (k: K) => setSort((cur) => {
    const n = !cur || cur.key !== k ? { key: k, dir: 'asc' as const } : cur.dir === 'asc' ? { key: k, dir: 'desc' as const } : null
    try { localStorage.setItem(storageKey, JSON.stringify(n)) } catch { /* */ }
    return n
  })
  return [sort, change] as const
}
