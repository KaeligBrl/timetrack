'use client'
import { useState, useTransition } from 'react'
import { PersonDot } from '@/components/avatars-context'
import { addNoteAction, deleteNoteAction, updateNoteAction } from '@/app/(app)/clients/[id]/projets/[tacheId]/actions'

export type BranchNote = { id: string; user_id: string; body: string; created_at: string; edited_at: string | null; author: string; color: string | null }

const fmt = (iso: string) => new Intl.DateTimeFormat('fr-FR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(iso))
const areaCls = 'w-full resize-y rounded-md border border-input bg-transparent px-2 py-1.5 text-xs'
const btnCls = 'h-7 rounded-md border px-2 text-xs hover:bg-muted disabled:opacity-50'
const linkCls = 'text-[11px] text-muted-foreground hover:text-foreground'

/** Notes d'un projet : de l'info à garder, rien à traiter et personne n'est notifié. La plus récente en haut. */
export function BranchNotes({ branchId, projectSlug, notes, currentUserId, title = true }: { branchId: string; projectSlug: string; notes: BranchNote[]; currentUserId?: string | null; title?: boolean }) {
  const [pending, start] = useTransition()
  const [open, setOpen] = useState(!title)
  const [text, setText] = useState('')
  const [edit, setEdit] = useState<{ id: string; text: string } | null>(null)
  const [confirmId, setConfirmId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const where = { branchId, projectSlug }
  const run = (action: Promise<{ error?: string }>, done: () => void) => start(async () => {
    setError(null)
    try { const r = await action; if (r.error) setError(r.error); else done() } catch { setError('Enregistrement impossible. Réessaie.') }
  })
  const add = () => { if (text.trim() && !pending) run(addNoteAction(where, text), () => setText('')) }
  const save = () => { if (edit?.text.trim() && !pending) run(updateNoteAction(where, edit.id, edit.text), () => setEdit(null)) }
  const keys = (submit: () => void, cancel?: () => void) => (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); submit() }
    if (e.key === 'Escape' && cancel) cancel()
  }

  return (
    <div className={title ? 'space-y-1.5 border-t pt-2' : 'space-y-1.5'}>
      {title && (
        <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="text-xs font-medium text-muted-foreground hover:text-foreground">
          {open ? '▾' : '▸'} Notes{notes.length ? ` · ${notes.length}` : ''}
        </button>
      )}
      {open && <>
        <p className="text-[11px] text-muted-foreground">Pour garder une info utile : consignes, préférences du client… Rien à traiter, et personne n’est notifié.</p>
        <textarea aria-label="Nouvelle note" rows={2} placeholder="Une info à retenir…" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={keys(add)} className={areaCls} />
        {text.trim() && <div className="flex justify-end"><button type="button" className={btnCls} disabled={pending} onClick={add}>Ajouter la note</button></div>}
        {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
        {[...notes].reverse().map((n) => {
          const mine = !!currentUserId && n.user_id === currentUserId
          return (
            <div key={n.id} className="flex items-start gap-2 rounded-md bg-muted/50 p-2">
              <span className="mt-0.5"><PersonDot id={n.user_id} name={n.author} color={n.color} size={20} /></span>
              <div className="min-w-0 flex-1 text-xs">
                <p><span className="font-semibold">{n.author}</span> <span className="text-muted-foreground">· {fmt(n.created_at)}{n.edited_at ? ' · modifiée' : ''}</span></p>
                {edit?.id === n.id ? (
                  <div className="mt-1 space-y-1.5">
                    <textarea autoFocus aria-label="Modifier la note" rows={Math.min(10, edit.text.split('\n').length + 1)} value={edit.text} onChange={(e) => setEdit({ id: n.id, text: e.target.value })} onKeyDown={keys(save, () => setEdit(null))} className={areaCls} />
                    <div className="flex justify-end gap-1.5">
                      <button type="button" className={btnCls} onClick={() => setEdit(null)}>Annuler</button>
                      <button type="button" className={btnCls} disabled={pending || !edit.text.trim()} onClick={save}>Enregistrer</button>
                    </div>
                  </div>
                ) : (<>
                  <p className="whitespace-pre-wrap break-words text-sm">{n.body}</p>
                  {mine && (
                    <div className="mt-0.5 flex gap-3">
                      <button type="button" className={linkCls} onClick={() => setEdit({ id: n.id, text: n.body })}>Modifier</button>
                      {confirmId === n.id ? (
                        <span className="flex gap-2 text-[11px]"><span className="text-destructive">Supprimer ?</span>
                          <button type="button" className="font-medium text-destructive hover:underline" disabled={pending} onClick={() => run(deleteNoteAction(where, n.id), () => setConfirmId(null))}>Oui</button>
                          <button type="button" className={linkCls} onClick={() => setConfirmId(null)}>Non</button></span>
                      ) : <button type="button" className={linkCls} onClick={() => setConfirmId(n.id)}>Supprimer</button>}
                    </div>
                  )}
                </>)}
              </div>
            </div>
          )
        })}
      </>}
    </div>
  )
}
