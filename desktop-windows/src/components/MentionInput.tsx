import { useRef, useState } from 'react'

export interface Mentionable { id: string; name: string; color: string | null }

/** Ids des personnes dont « @Nom » figure dans le texte. */
export function mentionsIn(text: string, people: Mentionable[]): string[] {
  return people.filter(p => text.includes(`@${p.name}`)).map(p => p.id)
}

/** Affiche un texte en surlignant les « @Nom » connus. */
export function MentionText({ text, people }: { text: string; people: Mentionable[] }) {
  const names = people.map(p => p.name).sort((a, b) => b.length - a.length)
  if (!names.length) return <>{text}</>
  const esc = names.map(n => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  const parts = text.split(new RegExp(`(@(?:${esc.join('|')}))`, 'g'))
  return <>{parts.map((p, i) => p.startsWith('@') && names.includes(p.slice(1)) ? <span key={i} className="mention">{p}</span> : p)}</>
}

/** Champ texte qui propose les personnes assignées quand on tape « @ ». */
export default function MentionInput({ value, onChange, onSubmit, onCancel, people, placeholder, autoFocus }: {
  value: string; onChange: (v: string) => void; onSubmit: () => void; onCancel?: () => void
  people: Mentionable[]; placeholder?: string; autoFocus?: boolean
}) {
  const ref = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState<string | null>(null)
  const [idx, setIdx] = useState(0)

  const matches = query == null ? [] : people.filter(p => p.name.toLowerCase().includes(query.toLowerCase())).slice(0, 6)

  function update(v: string) {
    onChange(v)
    const caret = ref.current?.selectionStart ?? v.length
    const m = /(^|\s)@([^@\s]*)$/.exec(v.slice(0, caret))
    setQuery(m ? m[2] : null)
    setIdx(0)
  }

  function pick(p: Mentionable) {
    const el = ref.current
    const caret = el?.selectionStart ?? value.length
    const before = value.slice(0, caret).replace(/@([^@\s]*)$/, `@${p.name} `)
    const next = before + value.slice(caret)
    onChange(next)
    setQuery(null)
    requestAnimationFrame(() => { el?.focus(); el?.setSelectionRange(before.length, before.length) })
  }

  return (
    <div className="mention-wrap">
      <input ref={ref} className="input" autoFocus={autoFocus} placeholder={placeholder} value={value}
        onChange={e => update(e.target.value)}
        onBlur={() => setTimeout(() => setQuery(null), 150)}
        onKeyDown={e => {
          if (matches.length) {
            if (e.key === 'ArrowDown') { e.preventDefault(); setIdx(i => (i + 1) % matches.length); return }
            if (e.key === 'ArrowUp') { e.preventDefault(); setIdx(i => (i - 1 + matches.length) % matches.length); return }
            if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); pick(matches[idx]); return }
            if (e.key === 'Escape') { setQuery(null); return }
          }
          if (e.key === 'Enter') onSubmit()
          if (e.key === 'Escape') onCancel?.()
        }} />
      {matches.length > 0 && (
        <div className="mention-menu">
          {matches.map((p, i) => (
            <button key={p.id} type="button" className={`mention-item${i === idx ? ' on' : ''}`} onMouseDown={e => { e.preventDefault(); pick(p) }}>
              <span style={{ background: p.color ?? '#94a3b8', width: 8, height: 8, borderRadius: 4, display: 'inline-block' }} /> {p.name}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
