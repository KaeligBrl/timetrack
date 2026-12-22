import { useState } from 'react'
import * as api from '../lib/api'

/** Ce que je fais pendant ce chrono : enregistré sur le temps en cours (visible ensuite dans le détail du projet). */
export default function EntryNote({ entryId, initial }: { entryId: string; initial: string }) {
  const [value, setValue] = useState(initial)
  const [saved, setSaved] = useState(initial)
  const [state, setState] = useState<'idle' | 'saving' | 'ok' | 'error'>('idle')

  async function save() {
    if (value.trim() === saved.trim()) return
    setState('saving')
    try {
      await api.setEntryNote(entryId, value)
      setSaved(value)
      setState('ok')
    } catch {
      setState('error')
    }
  }

  return (
    <div className="stack4">
      <input className="input" value={value} maxLength={200} placeholder="Sur quoi tu travailles ? (facultatif)"
        onChange={e => { setValue(e.target.value); setState('idle') }} onBlur={save}
        onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }} />
      <span className={`tiny-11 ${state === 'error' ? 'error' : 'muted'}`}>
        {state === 'saving' ? 'Enregistrement…' : state === 'ok' ? '✓ Enregistré' : state === 'error' ? "Impossible d'enregistrer" : '\u00a0'}
      </span>
    </div>
  )
}
