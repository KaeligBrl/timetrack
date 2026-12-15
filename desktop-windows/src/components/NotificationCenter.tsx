import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'
import * as api from '../lib/api'
import { ago, emptyState, isUnread, loadNotifState, loadNotifications, markAll, setNotifState, unreadCount, visibleItems, type NotifItem, type NotifState } from '../lib/notifications'
import { PersonDot } from './ui'

/** Centre de notifications (cloche) : commentaires sur mes projets et mentions, en direct. */
export default function NotificationCenter({ onOpenProject, onOpenAccompaniments, updateVersion, updating, onInstall }: {
  onOpenProject: (projectId: string, branchId: string, commentId: string) => void; onOpenAccompaniments: () => void; updateVersion?: string | null; updating?: boolean; onInstall?: () => void
}) {
  const [items, setItems] = useState<NotifItem[]>([])
  const [st, setSt] = useState<NotifState>(emptyState())
  const [open, setOpen] = useState(false)
  const [pos, setPos] = useState({ left: 8, bottom: 60, maxH: 420 })
  const box = useRef<HTMLDivElement>(null)

  const load = useCallback(async () => {
    try {
      const uid = await api.getUserId()
      if (!uid) return
      const [list, state] = await Promise.all([loadNotifications(supabase, uid), loadNotifState(supabase, uid)])
      setItems(list); setSt(state)
    } catch { /* hors ligne */ }
  }, [])

  useEffect(() => {
    load()
    const poll = setInterval(load, 60_000)
    const ch = supabase.channel('notif-center').on('postgres_changes', { event: '*', schema: 'public', table: 'branch_comments' }, () => load()).subscribe()
    return () => { clearInterval(poll); supabase.removeChannel(ch) }
  }, [load])

  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [open])

  async function setOne(id: string, patch: { read?: boolean; dismissed?: boolean }) {
    setSt(s => ({ ...s, read: patch.read ? new Set(s.read).add(id) : s.read, dismissed: patch.dismissed ? new Set(s.dismissed).add(id) : s.dismissed }))
    const uid = await api.getUserId()
    if (uid) await setNotifState(supabase, uid, id, patch)
  }
  async function all(what: 'read' | 'clear') {
    const now = new Date().toISOString()
    setSt(s => ({ ...s, readAt: now, clearedAt: what === 'clear' ? now : s.clearedAt }))
    const uid = await api.getUserId()
    if (uid) await markAll(supabase, uid, what)
  }

  const shown = visibleItems(items, st)
  const unread = unreadCount(items, st) + (updateVersion ? 1 : 0)
  return (
    <div ref={box} className="rel">
      <button className={`notif-pill${unread ? ' on' : ''}`} title="Notifications" onClick={e => { const r = e.currentTarget.getBoundingClientRect(); setPos({ left: 8, bottom: window.innerHeight - r.top + 8, maxH: r.top - 70 }); setOpen(!open) }}>
        Notifs <span className="notif-count">{unread > 99 ? '99+' : unread}</span>
      </button>
      {open && (
        <div className="notif-panel" style={{ left: pos.left, bottom: pos.bottom }}>
          <div className="notif-head">
            <strong className="small">Notifications</strong>
            <span className="row gap10">
              {unread > 0 && <button className="link-muted tiny-11" onClick={() => all('read')}>Tout marquer comme lu</button>}
              {shown.length > 0 && <button className="link-muted tiny-11" onClick={() => all('clear')}>Tout supprimer</button>}
            </span>
          </div>
          <div className="notif-list" style={{ maxHeight: Math.max(160, pos.maxH) }}>
            {updateVersion && (
              <div className="notif-item new" style={{ cursor: 'default' }}>
                <span style={{ fontSize: 20 }}>⬆️</span>
                <span className="stack4 grow min0" style={{ textAlign: 'left' }}>
                  <span className="tiny-11"><b>Mise à jour disponible</b> · Sheb’app v{updateVersion}</span>
                  <button className="btn btn-accent btn-small" style={{ alignSelf: 'flex-start' }} disabled={updating} onClick={onInstall}>{updating ? 'Installation…' : 'Installer maintenant'}</button>
                </span>
              </div>
            )}
            {shown.length === 0 && !updateVersion && <p className="muted small center" style={{ padding: 20 }}>Rien pour l’instant.</p>}
            {shown.map(n => {
              const isNew = isUnread(n, st)
              return (
                <div key={n.id} className={`notif-item${isNew ? ' new' : ''}`}>
                  <button className="notif-main" onClick={() => { setOpen(false); if (isNew) setOne(n.id, { read: true }); if (n.accompaniment) onOpenAccompaniments(); else if (n.project_id) onOpenProject(n.project_id, n.branch_id, n.kind === 'alert' ? '' : n.id) }}>
                    {n.kind === 'alert' ? <span style={{ width: 24, textAlign: 'center' }} aria-hidden>{n.icon}</span> : <PersonDot id={n.author_id} name={n.author} size={24} />}
                    <span className="stack2 grow min0" style={{ textAlign: 'left' }}>
                      <span className="tiny-11">{n.kind === 'alert' ? <b>{n.title}</b> : <b>{n.author}</b>} {n.kind === 'alert' ? '' : n.kind === 'resolved' ? 'a traité ton commentaire ✓' : n.mentioned ? 't’a mentionné(e)' : 'a commenté'} · <span className="muted">{n.project_name ? `${n.project_name} › ` : ''}{n.branch_name}</span></span>
                      <span className="tiny-11 muted notif-body">{n.body}</span>
                      <span className="muted" style={{ fontSize: 10 }}>{ago(n.created_at)}</span>
                    </span>
                  </button>
                  <span className="notif-actions">
                    {isNew ? <button title="Marquer comme lu" onClick={() => setOne(n.id, { read: true })}><span className="notif-dot" /></button> : <span style={{ width: 20, height: 20 }} />}
                    <button className="notif-x" title="Supprimer" onClick={() => setOne(n.id, { dismissed: true, read: true })}>✕</button>
                  </span>
                </div>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
