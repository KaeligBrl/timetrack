import { useCallback, useEffect, useState } from 'react'
import * as api from '../lib/api'
import type { BranchComment } from '../lib/types'

const fmt = (iso: string) => new Date(iso).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })

/** Fil de commentaires d'un projet : écrire, répondre, modifier et supprimer ses messages. */
export default function CommentThread({ branchId, compact = false }: { branchId: string; compact?: boolean }) {
  const [comments, setComments] = useState<BranchComment[]>([])
  const [me, setMe] = useState<string | null>(null)
  const [text, setText] = useState('')
  const [replyTo, setReplyTo] = useState<string | null>(null)
  const [replyText, setReplyText] = useState('')
  const [editId, setEditId] = useState<string | null>(null)
  const [editText, setEditText] = useState('')
  const [confirmId, setConfirmId] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(() => { api.getComments(branchId).then(setComments).catch(() => undefined) }, [branchId])
  useEffect(() => { load(); api.getUserId().then(setMe) }, [load])

  async function run(fn: () => Promise<void>) {
    setBusy(true); setError(null)
    try { await fn(); load() } catch (e) { setError(e instanceof Error ? e.message : String(e)) } finally { setBusy(false) }
  }
  const send = () => text.trim() && run(async () => { await api.addComment(branchId, text.trim()); setText('') })
  const reply = (parent: string) => replyText.trim() && run(async () => { await api.addComment(branchId, replyText.trim(), parent); setReplyText(''); setReplyTo(null) })
  const save = (id: string) => editText.trim() && run(async () => { await api.updateComment(id, editText.trim()); setEditId(null) })
  const toggleResolved = (c: BranchComment) => run(async () => { await api.setCommentResolved(c.id, !c.resolved_at) })
  const [showResolved, setShowResolved] = useState(false)
  const remove = (id: string) => run(async () => { await api.deleteComment(id); setConfirmId(null) })

  const allRoots = comments.filter(c => !c.parent_id || !comments.some(p => p.id === c.parent_id))
  const resolvedCount = allRoots.filter(c => c.resolved_at).length
  const roots = allRoots.filter(c => showResolved || !c.resolved_at)
  const repliesOf = (id: string) => comments.filter(c => c.parent_id === id)

  function renderItem(c: BranchComment, isReply = false) {
    const mine = c.user_id === me
    return (
      <div key={c.id} className="stack2" style={{ opacity: !isReply && c.resolved_at ? 0.6 : 1, marginLeft: isReply ? 18 : 0, borderLeft: isReply ? '2px solid var(--border, #e5e7eb)' : undefined, paddingLeft: isReply ? 8 : 0 }}>
        <div className="row gap6" style={{ alignItems: 'flex-start' }}>
          <span style={{ background: c.user_color ?? '#94a3b8', width: 8, height: 8, borderRadius: 4, marginTop: 5, flexShrink: 0 }} />
          <div className="stack1 min0 grow">
            <span className="tiny-11"><span className="strong">{c.user_name}</span> <span className="muted">· {fmt(c.created_at)}{c.edited_at ? ' · modifié' : ''}</span>{!isReply && c.resolved_at && <span className="text-green strong"> · ✓ Traité{c.resolved_by_name ? ` par ${c.resolved_by_name}` : ''}</span>}</span>
            {editId === c.id ? (
              <div className="row gap6">
                <input className="input" autoFocus value={editText} onChange={e => setEditText(e.target.value)}
                  onKeyDown={e => { if (e.key === 'Enter') save(c.id); if (e.key === 'Escape') setEditId(null) }} />
                <button className="link-accent" disabled={busy} onClick={() => save(c.id)}>OK</button>
                <button className="link-muted" onClick={() => setEditId(null)}>✕</button>
              </div>
            ) : (
              <span className="small" style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{c.body}</span>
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
      {!compact && comments.length === 0 && <span className="muted small">Aucun commentaire pour l'instant.</span>}
      {roots.map(c => (
        <div key={c.id} className="stack4">
          {renderItem(c)}
          {repliesOf(c.id).map(r => renderItem(r, true))}
          {replyTo === c.id && (
            <div className="row gap6" style={{ marginLeft: 18 }}>
              <input className="input" autoFocus placeholder={`Répondre à ${c.user_name}…`} value={replyText} onChange={e => setReplyText(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') reply(c.id); if (e.key === 'Escape') setReplyTo(null) }} />
              <button className="link-accent" disabled={busy || !replyText.trim()} onClick={() => reply(c.id)}>Envoyer</button>
            </div>
          )}
        </div>
      ))}
      {resolvedCount > 0 && (
        <button className="link-muted tiny-11" style={{ alignSelf: 'flex-start' }} onClick={() => setShowResolved(s => !s)}>
          {showResolved ? 'Masquer les commentaires traités' : `Afficher les commentaires traités (${resolvedCount})`}
        </button>
      )}
      <div className="row gap6">
        <input className="input" placeholder="Ajouter un commentaire…" value={text} onChange={e => setText(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') send() }} />
        <button className="link-accent" disabled={busy || !text.trim()} onClick={send}>Envoyer</button>
      </div>
      {error && <p className="error small">{error}</p>}
    </div>
  )
}
