'use client'
import { useState } from 'react'

const fr = (iso: string) => iso.split('-').reverse().join('/')

/** Date facultative : vide = « — » (le champ date natif affiche sinon la date du jour). */
export function DateCell({ value, onChange, danger = false }: { value: string | null; onChange: (v: string) => void; danger?: boolean }) {
  const [editing, setEditing] = useState(false)
  if (editing) {
    return (
      <span className="inline-flex items-center gap-1">
        <input type="date" autoFocus defaultValue={value ?? ''} className="h-7 rounded-md border bg-transparent px-1 text-xs"
          onBlur={(e) => { setEditing(false); if (e.target.value !== (value ?? '')) onChange(e.target.value) }}
          onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); if (e.key === 'Escape') setEditing(false) }} />
        {value && <button type="button" title="Effacer" className="text-xs text-muted-foreground hover:text-destructive" onMouseDown={(e) => { e.preventDefault(); setEditing(false); onChange('') }}>✕</button>}
      </span>
    )
  }
  return (
    <button type="button" onClick={() => setEditing(true)}
      className={`h-7 rounded-md px-1 text-left text-xs hover:bg-muted ${danger ? 'font-semibold text-destructive' : ''}`}>
      {value ? fr(value) : <span className="opacity-40">—</span>}
    </button>
  )
}
