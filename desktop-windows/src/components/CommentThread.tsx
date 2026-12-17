import { getFocus, setFocus } from '../lib/focus'
import { useCallback, useEffect, useState } from 'react'
import * as api from '../lib/api'
import type { BranchComment } from '../lib/types'
import MentionInput, { MentionText, mentionsIn, type Mentionable } from './MentionInput'

const fmt = (iso: string) => new Date(iso).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })

/** Fil de commentaires d'un projet : écrire, répondre, modifier et supprimer ses messages. */
export default function CommentThread({ branchId, compact = false }: { branchId: string; compact?: boolean }) {
  const [comments, setComments] = useState<BranchComment[]>([])
  const [me, setMe] = useState<string | null>(null)
  const [people, setPeople] = useState<Mentionable[]>([])
  const [text, setText] = useState('')
  const [replyTo, setReplyTo] = useState<string | null>(null)
  const [replyText, setReplyText] = useState('')
  const [editId, setEditId] = useState<string | null>(null)
  const [editText, setEditText] = useState('')
  const [confirmId, setConfirmId] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(() => { api.getComments(branchId).then(setComments).catch(() => undefined) }, [branchId])
  const [showResolved, setShowResolved] = useState(false)
  // Commentaire ciblé par une notification : défile jusqu'à lui et le surligne quelques secondes
  useEffect(() => {
    const f = getFocus()
    if (!f || f.branchId !== branchId) return
    const el = document.getElementById(`comment-${f.commentId}`)
    if (!el) {
      // Commentaire traité (masqué par défaut) : on l'affiche, puis l'effet repasse ici
      if (!showResolved && comments.some(c => c.id === f.commentId)) setShowResolved(true)
      return
    }
    setFocus(null)
    setTimeout(() => el.scrollIntoView({ behavior: 'smooth', block: 'center' }), 100)
    el.classList.add('comment-flash')
    setTimeout(() => el.classList.remove('comment-flash'), 10000)
  }, [comments, branchId, showResolved])
  useEffect(() => { load(); api.getUserId().then(setMe); api.getBranchAssignees(branchId).then(setPeople).catch(() => undefined) }, [load, branchId])

  async function run(fn: () => Promise<void>) {
    setBusy(true); setError(null)
    try { await fn(); load() } catch (e) { setError(e instanceof Error ? e.message : String(e)) } finally { setBusy(false) }
  }
  const send = () => text.trim() && run(async () => { await api.addComment(branchId, text.trim(), null, mentionsIn(text, people)); setText('') })
  const reply = (parent: string) => replyText.trim() && run(async () => { await api.addComment(branchId, replyText.trim(), parent, mentionsIn(replyText, people)); setReplyText(''); setReplyTo(null) })
  const save = (id: string) => editText.trim() && run(async () => { await api.updateComment(id, editText.trim(), mentionsIn(editText, people)); setEditId(null) })
  const [undoId, setUndoId] = useState<string | null>(null)
  const toggleResolved = (c: BranchComment) => run(async () => {
    await api.setCommentResolved(c.id, !c.resolved_at)
    if (!c.resolved_at) { setUndoId(c.id); setTimeout(() => setUndoId(u => (u === c.id ? null : u)), 3500) }
  })
  const undo = (id: string) => run(async () => { await api.setCommentResolved(id, false); setUndoId(null) })
  const remove = (id: string) => run(async () => { await api.deleteComment(id); setConfirmId(null) })

  const allRoots = comments.filter(c => !c.parent_id || !comments.some(p => p.id === c.parent_id))
  const resolvedCount = allRoots.filter(c => c.resolved_at).length
  const roots = allRoots.filter(c => showResolved || !c.resolved_at)
  const repliesOf = (id: string) => comments.filter(c => c.parent_id === id)

  function renderItem(c: BranchComment, isReply = false) {
    const mine = c.user_id === me
    return (
      <div key={c.id} id={`comment-${c.id}`} className="stack2 comment-item" style={{ opacity: !isReply && c.resolved_at ? 0.6 : 1, marginLeft: isReply ? 18 : 0, borderLeft: isReply ? '2px solid var(--border, #e5e7eb)' : undefined, paddingLeft: isReply ? 8 : 0 }}>
        <div className="row gap6" style={{ alignItems: 'flex-start' }}>
          <span style={{ background: c.user_color ?? '#94a3b8', width: 8, height: 8, borderRadius: 4, marginTop: 5, flexShrink: 0 }} />
          <div className="stack1 min0 grow">
            <span className="tiny-11"><span className="strong">{c.user_name}</span> <span className="muted">· {fmt(c.created_at)}{c.edited_at ? ' · modifié' : ''}</span>{!isReply && c.resolved_at && <span className="text-green strong"> · ✓ Traité{c.resolved_by_name ? ` par ${c.resolved_by_name}` : ''}</span>}</span>
            {editId === c.id ? (
              <div className="row gap6">
                <MentionInput autoFocus value={editText} onChange={setEditText} people={people} onSubmit={() => save(c.id)} onCancel={() => setEditId(null)} />
                <button className="link-accent" disabled={busy} onClick={() => save(c.id)}>OK</button>
                <button className="link-muted" onClick={() => setEditId(null)}>✕</button>
              </div>
            ) : (
              <span className="small" style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}><MentionText text={c.body} people={people} /></span>
            )}
            {editId !== c.id && (
              <span className="row gap8 tiny-11">
                {!isReply && <button className={c.resolved_at ? 'link-muted' : 'link-accent'} disabled={busy} onClick={() => toggleResolved(c)}>{c.resolved_at ? 'Rouvrir' : '✓ Marquer traité'}</button>}
                {!isReply && <button className="link-muted" onClick={() => { setReplyTo(replyTo === c.id ? null : c.id); setReplyText('') }}>Répondre</button>}
                {mine && <button className="link-muted" onClick={() => { setEditId(c.id); setEditText(c.body) }}>Modifier</button>}
                {mine && (confirmId === c.id ? (
                  <span className="row gap6"><span className="text-red">Supprimer{repliesOf(c.id).length ? ' avec ses réponses' : ''} ?</span>
                    <button className="link-accent" disabled={busy} onClick={() => remove(c.id)}>Oui</button>
                    <button className="link-muted" onClick={() => setConfirmId(null)}>Non</button></span>
                ) : <button className="link-muted" onClick={() => setConfirmId(c.id)}>Supprimer</button>)}
              </span>
            )}
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="stack6">
      <span className="muted tiny-11">Pour demander une action ou poser une question. L’équipe du projet est notifiée, et on marque le commentaire traité une fois que c’est fait.</span>
      {!compact && comments.length === 0 && <span className="muted small">Aucun commentaire pour l'instant.</span>}
      {roots.map(c => (
        <div key={c.id} className="stack4">
          {renderItem(c)}
          {repliesOf(c.id).map(r => renderItem(r, true))}
          {replyTo === c.id && (
            <div className="row gap6" style={{ marginLeft: 18 }}>
              <MentionInput autoFocus placeholder={`Répondre à ${c.user_name}… (@ pour mentionner)`} value={replyText} onChange={setReplyText} people={people} onSubmit={() => reply(c.id)} onCancel={() => setReplyTo(null)} />
              <button className="link-accent" disabled={busy || !replyText.trim()} onClick={() => reply(c.id)}>Envoyer</button>
            </div>
          )}
        </div>
      ))}
      {undoId && (
        <span className="row gap8 tiny-11"><span className="text-green strong">✓ Commentaire marqué traité</span>
          <button className="link-accent" disabled={busy} onClick={() => undo(undoId)}>Annuler</button></span>
      )}
      {resolvedCount > 0 && (
        <button className="link-muted tiny-11" style={{ alignSelf: 'flex-start' }} onClick={() => setShowResolved(s => !s)}>
          {showResolved ? 'Masquer les commentaires traités' : `Afficher les commentaires traités (${resolvedCount})`}
        </button>
      )}
      <div className="row gap6">
        <MentionInput placeholder="Ce qu’il y a à faire… (@ pour prévenir quelqu’un)" value={text} onChange={setText} people={people} onSubmit={send} />
        <button className="link-accent" disabled={busy || !text.trim()} onClick={send}>Envoyer</button>
      </div>
      {error && <p className="error small">{error}</p>}
    </div>
  )
}
