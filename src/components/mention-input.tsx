'use client'
import { PersonDot } from '@/components/avatars-context'
import { useRef, useState } from 'react'

export type Mentionable = { id: string; name: string; color?: string | null }

/** Ids des personnes dont « @Nom » figure dans le texte. */
export function mentionsIn(text: string, people: Mentionable[]): string[] {
  return people.filter((p) => text.includes(`@${p.name}`)).map((p) => p.id)
}

/** Affiche un texte en surlignant les « @Nom » connus. */
export function MentionText({ text, people }: { text: string; people: Mentionable[] }) {
  const names = people.map((p) => p.name).sort((a, b) => b.length - a.length)
  if (!names.length) return <>{text}</>
  const esc = names.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  const parts = text.split(new RegExp(`(@(?:${esc.join('|')}))`, 'g'))
  return <>{parts.map((p, i) => (p.startsWith('@') && names.includes(p.slice(1)) ? <span key={i} className="font-semibold text-primary">{p}</span> : p))}</>
}

/** Champ texte qui propose les personnes assignées quand on tape « @ ». */
export function MentionInput({ value, onChange, onSubmit, onCancel, people, placeholder, autoFocus, className }: {
  value: string; onChange: (v: string) => void; onSubmit: () => void; onCancel?: () => void
  people: Mentionable[]; placeholder?: string; autoFocus?: boolean; className?: string
}) {
  const ref = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState<string | null>(null)
  const [idx, setIdx] = useState(0)
  const matches = query == null ? [] : people.filter((p) => p.name.toLowerCase().includes(query.toLowerCase())).slice(0, 6)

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
    onChange(before + value.slice(caret))
    setQuery(null)
    requestAnimationFrame(() => { el?.focus(); el?.setSelectionRange(before.length, before.length) })
  }

  return (
    <div className="relative min-w-0 flex-1">
      <input ref={ref} autoFocus={autoFocus} placeholder={placeholder} value={value} className={className}
        onChange={(e) => update(e.target.value)}
        onBlur={() => setTimeout(() => setQuery(null), 150)}
        onKeyDown={(e) => {
          if (matches.length) {
            if (e.key === 'ArrowDown') { e.preventDefault(); setIdx((i) => (i + 1) % matches.length); return }
            if (e.key === 'ArrowUp') { e.preventDefault(); setIdx((i) => (i - 1 + matches.length) % matches.length); return }
            if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); pick(matches[idx]); return }
            if (e.key === 'Escape') { setQuery(null); return }
          }
          if (e.key === 'Enter') onSubmit()
          if (e.key === 'Escape') onCancel?.()
        }} />
      {matches.length > 0 && (
        <div className="absolute bottom-full left-0 z-50 mb-1 flex min-w-[200px] flex-col rounded-md border bg-popover p-1 shadow-lg">
          {matches.map((p, i) => (
            <button key={p.id} type="button" onMouseDown={(e) => { e.preventDefault(); pick(p) }}
              className={`flex items-center gap-2 rounded px-2 py-1.5 text-left text-sm hover:bg-muted ${i === idx ? 'bg-muted' : ''}`}>
              <PersonDot id={p.id} name={p.name} color={p.color} size={20} /> {p.name}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
