import { useState } from 'react'

const fr = (iso: string) => iso.split('-').reverse().join('/')

/** Date facultative : vide = « — » (le champ date natif affiche sinon la date du jour). */
export default function DateCell({ value, onChange, danger = false }: { value: string | null; onChange: (v: string) => void; danger?: boolean }) {
  const [editing, setEditing] = useState(false)
  if (editing) {
    return (
      <span className="row gap6 align-center">
        <input type="date" className="cell-date" autoFocus defaultValue={value ?? ''}
          onBlur={e => { setEditing(false); if (e.target.value !== (value ?? '')) onChange(e.target.value) }}
          onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); if (e.key === 'Escape') setEditing(false) }} />
        {value && <button className="icon-btn muted" title="Effacer" onMouseDown={e => { e.preventDefault(); setEditing(false); onChange('') }}>✕</button>}
      </span>
    )
  }
  return (
    <button className={`cell-text small${danger ? ' text-red' : ''}`} style={danger ? { fontWeight: 600 } : undefined} onClick={() => setEditing(true)}>
      {value ? fr(value) : <span style={{ opacity: 0.4 }}>—</span>}
    </button>
  )
}
