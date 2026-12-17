import { useCallback, useEffect, useState, type KeyboardEvent } from 'react'
import * as api from '../lib/api'
import type { BranchNote } from '../lib/types'

const fmt = (iso: string) => new Date(iso).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })

/** Notes d'un projet : de l'info à garder, rien à traiter et personne n'est notifié. La plus récente en haut. */
export default function BranchNotes({ branchId, title = true }: { branchId: string; title?: boolean }) {
  const [notes, setNotes] = useState<BranchNote[]>([])
  const [me, setMe] = useState<string | null>(null)
  const [open, setOpen] = useState(!title)
  const [text, setText] = useState('')
  const [edit, setEdit] = useState<{ id: string; text: string } | null>(null)
  const [confirmId, setConfirmId] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(() => api.getNotes(branchId).then(setNotes).catch(() => undefined), [branchId])
  useEffect(() => { load(); api.getUserId().then(setMe) }, [load, open])

  async function run(fn: () => Promise<void>, done: () => void) {
    setBusy(true); setError(null)
    try { await fn(); done(); await load() } catch { setError('Enregistrement impossible. Réessaie.') } finally { setBusy(false) }
  }
  const add = () => { if (text.trim() && !busy) run(() => api.addNote(branchId, text.trim()), () => setText('')) }
  const save = () => { if (edit?.text.trim() && !busy) run(() => api.updateNote(edit.id, edit.text.trim()), () => setEdit(null)) }
  const keys = (submit: () => void, cancel?: () => void) => (e: KeyboardEvent) => {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); submit() }
    if (e.key === 'Escape' && cancel) { e.stopPropagation(); cancel() }
  }

  return (
    <div className="stack6">
      {title && <>
        <div className="divider" />
        <button className="link-muted strong tiny-11" style={{ alignSelf: 'flex-start' }} onClick={() => setOpen(o => !o)} aria-expanded={open}>
          {open ? '▾' : '▸'} Notes{notes.length ? ` · ${notes.length}` : ''}
        </button>
      </>}
      {open && <>
        <span className="muted tiny-11">Pour garder une info utile : consignes, préférences du client… Rien à traiter, et personne n’est notifié.</span>
        <textarea className="input note-area" aria-label="Nouvelle note" rows={2} placeholder="Une info à retenir…" value={text} onChange={e => setText(e.target.value)} onKeyDown={keys(add)} />
        {text.trim() && <button className="btn btn-bordered btn-small" style={{ alignSelf: 'flex-end' }} disabled={busy} onClick={add}>Ajouter la note</button>}
        {error && <p role="alert" className="error small">{error}</p>}
        {[...notes].reverse().map(n => (
          <div key={n.id} className="note-item stack2">
            <span className="tiny-11"><span style={{ display: 'inline-block', background: n.user_color ?? '#94a3b8', width: 8, height: 8, borderRadius: 4, marginRight: 6 }} /><span className="strong">{n.user_name}</span> <span className="muted">· {fmt(n.created_at)}{n.edited_at ? ' · modifiée' : ''}</span></span>
            {edit?.id === n.id ? (<>
              <textarea autoFocus className="input note-area" aria-label="Modifier la note" rows={Math.min(10, edit.text.split('\n').length + 1)} value={edit.text} onChange={e => setEdit({ id: n.id, text: e.target.value })} onKeyDown={keys(save, () => setEdit(null))} />
              <div className="row gap6" style={{ justifyContent: 'flex-end' }}>
                <button className="btn btn-plain btn-small" onClick={() => setEdit(null)}>Annuler</button>
                <button className="btn btn-bordered btn-small" disabled={busy || !edit.text.trim()} onClick={save}>Enregistrer</button>
              </div>
            </>) : (<>
              <span className="small" style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{n.body}</span>
              {n.user_id === me && (
                <span className="row gap8 tiny-11">
                  <button className="link-muted" onClick={() => setEdit({ id: n.id, text: n.body })}>Modifier</button>
                  {confirmId === n.id ? (
                    <span className="row gap6"><span className="text-red">Supprimer ?</span>
                      <button className="link-accent" disabled={busy} onClick={() => run(() => api.deleteNote(n.id), () => setConfirmId(null))}>Oui</button>
                      <button className="link-muted" onClick={() => setConfirmId(null)}>Non</button></span>
                  ) : <button className="link-muted" onClick={() => setConfirmId(n.id)}>Supprimer</button>}
                </span>
              )}
            </>)}
          </div>
        ))}
      </>}
    </div>
  )
}
