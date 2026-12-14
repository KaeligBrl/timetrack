import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'
import * as api from '../lib/api'
import { ago, loadNotifications, unreadCount, type NotifItem } from '../lib/notifications'
import { PersonDot } from './ui'

/** Centre de notifications (cloche) : commentaires sur mes projets et mentions, en direct. */
export default function NotificationCenter({ onOpenProject, updateVersion, updating, onInstall }: {
  onOpenProject: (projectId: string) => void; updateVersion?: string | null; updating?: boolean; onInstall?: () => void
}) {
  const [items, setItems] = useState<NotifItem[]>([])
  const [readAt, setReadAt] = useState<string | null>(null)
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)

  const load = useCallback(async () => {
    try {
      const uid = await api.getUserId()
      if (!uid) return
      const [list, { data }] = await Promise.all([
        loadNotifications(supabase, uid),
        supabase.from('profiles').select('notifications_read_at').eq('id', uid).maybeSingle(),
      ])
      setItems(list); setReadAt((data?.notifications_read_at as string | null) ?? null)
    } catch { /* hors ligne */ }
  }, [])

  useEffect(() => {
    load()
    const poll = setInterval(load, 60_000)
    const ch = supabase.channel('notif-center').on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'branch_comments' }, () => load()).subscribe()
    return () => { clearInterval(poll); supabase.removeChannel(ch) }
  }, [load])

  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [open])

  async function markRead() {
    const uid = await api.getUserId()
    const now = new Date().toISOString()
    setReadAt(now)
    if (uid) await supabase.from('profiles').update({ notifications_read_at: now }).eq('id', uid)
  }

  const unread = unreadCount(items, readAt) + (updateVersion ? 1 : 0)
  return (
    <div ref={box} className="rel">
      <button className="icon-btn notif-btn" title="Notifications" onClick={() => setOpen(!open)}>
        🔔{unread > 0 && <span className="notif-badge">{unread > 99 ? '99+' : unread}</span>}
      </button>
      {open && (
        <div className="notif-panel">
          <div className="notif-head">
            <strong className="small">Notifications</strong>
            {unread > 0 && <button className="link-muted tiny-11" onClick={markRead}>Tout marquer comme lu</button>}
          </div>
          <div className="notif-list">
            {updateVersion && (
              <div className="notif-item new" style={{ cursor: 'default' }}>
                <span style={{ fontSize: 20 }}>⬆️</span>
                <span className="stack4 grow min0" style={{ textAlign: 'left' }}>
                  <span className="tiny-11"><b>Mise à jour disponible</b> · She’app v{updateVersion}</span>
                  <button className="btn btn-accent btn-small" style={{ alignSelf: 'flex-start' }} disabled={updating} onClick={onInstall}>{updating ? 'Installation…' : 'Installer maintenant'}</button>
                </span>
              </div>
            )}
            {items.length === 0 && !updateVersion && <p className="muted small center" style={{ padding: 20 }}>Rien pour l’instant.</p>}
            {items.map(n => {
              const isNew = !readAt || n.created_at > readAt
              return (
                <button key={n.id} className={`notif-item${isNew ? ' new' : ''}`} onClick={() => { setOpen(false); if (n.project_id) onOpenProject(n.project_id) }}>
                  <PersonDot id={n.author_id} name={n.author} size={24} />
                  <span className="stack2 grow min0" style={{ textAlign: 'left' }}>
                    <span className="tiny-11"><b>{n.author}</b> {n.mentioned ? 't’a mentionné(e)' : 'a commenté'} · <span className="muted">{n.project_name ? `${n.project_name} › ` : ''}{n.branch_name}</span></span>
                    <span className="tiny-11 muted notif-body">{n.body}</span>
                    <span className="muted" style={{ fontSize: 10 }}>{ago(n.created_at)}</span>
                  </span>
                  {isNew && <span className="notif-dot" />}
                </button>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
