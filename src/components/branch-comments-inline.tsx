'use client'
import { PersonDot } from '@/components/avatars-context'
import { useEffect, useState, useTransition } from 'react'
import { MentionInput, MentionText, mentionsIn, type Mentionable } from '@/components/mention-input'
import { addCommentAction, updateCommentAction, deleteCommentAction, resolveCommentAction } from '@/app/(app)/clients/[id]/projets/[tacheId]/actions'

export type InlineComment = {
  id: string; user_id: string; body: string; created_at: string
  parent_id: string | null; edited_at: string | null
  resolved_at?: string | null; resolved_by_name?: string | null
  author: string; color: string | null
}

const fmt = (iso: string) => new Intl.DateTimeFormat('fr-FR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(iso))
const inputCls = 'h-7 flex-1 rounded-md border border-input bg-transparent px-2 text-xs'
const btnCls = 'h-7 rounded-md border px-2 text-xs hover:bg-muted disabled:opacity-50'
const linkCls = 'text-[11px] text-muted-foreground hover:text-foreground'

/** Fil de commentaires d'un projet : écrire, répondre, modifier et supprimer ses messages. */
export function BranchCommentsInline({ branchId, projectSlug, comments, currentUserId, title = true, people = [] }: {
  branchId: string; projectSlug: string; comments: InlineComment[]; currentUserId?: string | null; title?: boolean; people?: Mentionable[]
}) {
  // Arrivée depuis une notification (#comment-<id>) : défile jusqu'au commentaire et le surligne quelques secondes
  useEffect(() => {
    const go = (retry = true) => {
      const m = /^#comment-(.+)$/.exec(window.location.hash)
      const el = m && document.getElementById(`comment-${m[1]}`)
      if (!el) {
        // Commentaire traité (masqué par défaut) : on l'affiche puis on réessaie une fois
        if (m && retry && comments.some((c) => c.id === m[1])) { setShowResolved(true); setTimeout(() => go(false), 150) }
        return
      }
      el.scrollIntoView({ behavior: 'smooth', block: 'center' })
      el.classList.add('bg-yellow-200/70', 'ring-2', 'ring-yellow-400')
      setTimeout(() => el.classList.remove('bg-yellow-200/70', 'ring-2', 'ring-yellow-400'), 10000)
    }
    const onHash = () => go()
    const t = setTimeout(onHash, 300)
    window.addEventListener('hashchange', onHash)
    return () => { clearTimeout(t); window.removeEventListener('hashchange', onHash) }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps -- une seule fois : pas de nouveau défilement à chaque rafraîchissement

  const [pending, start] = useTransition()
  const [text, setText] = useState('')
  const [replyTo, setReplyTo] = useState<string | null>(null)
  const [replyText, setReplyText] = useState('')
  const [editId, setEditId] = useState<string | null>(null)
  const [editText, setEditText] = useState('')
  const [confirmId, setConfirmId] = useState<string | null>(null)

  const fd = (o: Record<string, string>) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) f.set(k, v); f.set('project_slug', projectSlug); f.set('branch_id', branchId); f.set('tache_id', branchId); return f }
  const send = () => text.trim() && start(async () => { await addCommentAction(fd({ body: text.trim(), mentions: mentionsIn(text, people).join(',') })); setText('') })
  const reply = (parent: string) => replyText.trim() && start(async () => { await addCommentAction(fd({ body: replyText.trim(), parent_id: parent, mentions: mentionsIn(replyText, people).join(',') })); setReplyText(''); setReplyTo(null) })
  const save = (id: string) => editText.trim() && start(async () => { await updateCommentAction(fd({ comment_id: id, body: editText.trim(), mentions: mentionsIn(editText, people).join(',') })); setEditId(null) })
  const [showResolved, setShowResolved] = useState(false)
  const [open, setOpen] = useState(!title)
  const [undoId, setUndoId] = useState<string | null>(null)
  const toggleResolved = (c: InlineComment) => start(async () => {
    await resolveCommentAction(fd({ comment_id: c.id, resolved: c.resolved_at ? '0' : '1' }))
    if (!c.resolved_at) { setUndoId(c.id); setTimeout(() => setUndoId((u) => (u === c.id ? null : u)), 3500) }
  })
  const undo = (id: string) => start(async () => { await resolveCommentAction(fd({ comment_id: id, resolved: '0' })); setUndoId(null) })
  const remove = (id: string) => start(async () => { await deleteCommentAction(fd({ comment_id: id })); setConfirmId(null) })

  const allRoots = comments.filter((c) => !c.parent_id || !comments.some((p) => p.id === c.parent_id))
  const resolvedCount = allRoots.filter((c) => c.resolved_at).length
  const roots = allRoots.filter((c) => showResolved || !c.resolved_at)
  const todo = allRoots.length - resolvedCount
  const repliesOf = (id: string) => comments.filter((c) => c.parent_id === id)

  const item = (c: InlineComment, isReply = false) => {
    const mine = !!currentUserId && c.user_id === currentUserId
    return (
      <div key={c.id} id={`comment-${c.id}`} className={`flex items-start gap-2 rounded-md transition-colors duration-1000 ${isReply ? 'ml-4 border-l-2 pl-2' : ''} ${!isReply && c.resolved_at ? 'opacity-60' : ''}`}>
        <span className="mt-0.5"><PersonDot id={c.user_id} name={c.author} color={c.color} size={20} /></span>
        <div className="min-w-0 flex-1 text-xs">
          <p><span className="font-semibold">{c.author}</span> <span className="text-muted-foreground">· {fmt(c.created_at)}{c.edited_at ? ' · modifié' : ''}</span>{!isReply && c.resolved_at && <span className="font-semibold text-green-600 dark:text-green-400"> · ✓ Traité{c.resolved_by_name ? ` par ${c.resolved_by_name}` : ''}</span>}</p>
          {editId === c.id ? (
            <div className="mt-1 flex gap-1.5">
              <MentionInput autoFocus value={editText} onChange={setEditText} people={people} className={inputCls + ' w-full'} onSubmit={() => save(c.id)} onCancel={() => setEditId(null)} />
              <button type="button" className={btnCls} disabled={pending} onClick={() => save(c.id)}>OK</button>
              <button type="button" className={btnCls} onClick={() => setEditId(null)}>✕</button>
            </div>
          ) : (
            <p className="whitespace-pre-wrap break-words text-sm"><MentionText text={c.body} people={people} /></p>
          )}
          {editId !== c.id && (
            <div className="mt-0.5 flex gap-3">
              {!isReply && <button type="button" className={c.resolved_at ? linkCls : 'text-[11px] font-medium text-primary hover:underline'} disabled={pending} onClick={() => toggleResolved(c)}>{c.resolved_at ? 'Rouvrir' : '✓ Marquer traité'}</button>}
              {!isReply && <button type="button" className={linkCls} onClick={() => { setReplyTo(replyTo === c.id ? null : c.id); setReplyText('') }}>Répondre</button>}
              {mine && <button type="button" className={linkCls} onClick={() => { setEditId(c.id); setEditText(c.body) }}>Modifier</button>}
              {mine && (confirmId === c.id ? (
                <span className="flex gap-2 text-[11px]"><span className="text-destructive">Supprimer{repliesOf(c.id).length ? ' avec ses réponses' : ''} ?</span>
                  <button type="button" className="font-medium text-destructive hover:underline" disabled={pending} onClick={() => remove(c.id)}>Oui</button>
                  <button type="button" className={linkCls} onClick={() => setConfirmId(null)}>Non</button></span>
              ) : <button type="button" className={linkCls} onClick={() => setConfirmId(c.id)}>Supprimer</button>)}
            </div>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="border-t pt-2 space-y-1.5">
      {title && (
        <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="text-xs font-medium text-muted-foreground hover:text-foreground">
          {open ? '▾' : '▸'} Commentaires{todo ? ` · ${todo} à traiter` : ''}
        </button>
      )}
      {open && <>
      <p className="text-[11px] text-muted-foreground">Pour demander une action ou poser une question. L’équipe du projet est notifiée, et on marque le commentaire traité une fois que c’est fait.</p>
      {roots.map((c) => (
        <div key={c.id} className="space-y-1">
          {item(c)}
          {repliesOf(c.id).map((r) => item(r, true))}
          {replyTo === c.id && (
            <div className="ml-4 flex gap-1.5">
              <MentionInput autoFocus placeholder={`Répondre à ${c.author}… (@ pour mentionner)`} value={replyText} onChange={setReplyText} people={people} className={inputCls + ' w-full'} onSubmit={() => reply(c.id)} onCancel={() => setReplyTo(null)} />
              <button type="button" className={btnCls} disabled={pending || !replyText.trim()} onClick={() => reply(c.id)}>Envoyer</button>
            </div>
          )}
        </div>
      ))}
      {undoId && (
        <p className="flex gap-2 text-[11px]"><span className="font-semibold text-green-600 dark:text-green-400">✓ Commentaire marqué traité</span>
          <button type="button" className="font-medium text-primary hover:underline" disabled={pending} onClick={() => undo(undoId)}>Annuler</button></p>
      )}
      {resolvedCount > 0 && (
        <button type="button" className={linkCls} onClick={() => setShowResolved((s) => !s)}>
          {showResolved ? 'Masquer les commentaires traités' : `Afficher les commentaires traités (${resolvedCount})`}
        </button>
      )}
      <div className="flex gap-1.5">
        <MentionInput placeholder="Ce qu’il y a à faire… (@ pour prévenir quelqu’un)" value={text} onChange={setText} people={people} className={inputCls + ' w-full'} onSubmit={send} />
        <button type="button" className={btnCls} disabled={pending || !text.trim()} onClick={send}>Envoyer</button>
      </div>
      </>}
    </div>
  )
}
