'use client'
import Link from 'next/link'
import { useCallback, useEffect, useRef, useState } from 'react'
import { createBrowserClient } from '@/lib/supabase/client'
import { ago, emptyState, isUnread, unreadCount, visibleItems, type NotifItem, type NotifState } from '@/lib/notifications'
import { PersonDot } from '@/components/avatars-context'
import { getNotificationsAction, markAllNotificationsAction, setNotifStateAction } from '@/app/(app)/notifications-actions'

/** Centre de notifications : commentaires sur mes projets et mentions, en direct. */
export function NotificationBell() {
  const [items, setItems] = useState<NotifItem[]>([])
  const [st, setSt] = useState<NotifState>(emptyState())
  const [open, setOpen] = useState(false)
  const [pos, setPos] = useState<{ left: number; top: number; maxH: number }>({ left: 8, top: 60, maxH: 500 })
  const box = useRef<HTMLDivElement>(null)

  const load = useCallback(async () => {
    try {
      const r = await getNotificationsAction()
      setItems(r.items)
      setSt({ readAt: r.state.readAt, clearedAt: r.state.clearedAt, read: new Set(r.state.read), dismissed: new Set(r.state.dismissed) })
    } catch { /* hors ligne */ }
  }, [])

  useEffect(() => {
    load()
    const poll = setInterval(load, 60_000)
    const supabase = createBrowserClient()
    const ch = supabase.channel('notif-bell').on('postgres_changes', { event: '*', schema: 'public', table: 'branch_comments' }, () => load()).subscribe()
    return () => { clearInterval(poll); supabase.removeChannel(ch) }
  }, [load])

  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [open])

  function setOne(id: string, patch: { read?: boolean; dismissed?: boolean }) {
    setSt((s) => ({ ...s, read: patch.read ? new Set(s.read).add(id) : s.read, dismissed: patch.dismissed ? new Set(s.dismissed).add(id) : s.dismissed }))
    setNotifStateAction(id, patch)
  }
  function all(what: 'read' | 'clear') {
    const now = new Date().toISOString()
    setSt((s) => ({ ...s, readAt: now, clearedAt: what === 'clear' ? now : s.clearedAt }))
    markAllNotificationsAction(what)
  }

  const shown = visibleItems(items, st)
  const unread = unreadCount(items, st)
  return (
    <div ref={box} className="relative">
      <button type="button" onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); const left = Math.max(8, Math.min(r.left, window.innerWidth - 392)); setPos({ left, top: r.bottom + 8, maxH: window.innerHeight - r.bottom - 70 }); setOpen(!open) }} title="Notifications"
        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${unread ? 'border-red-500 bg-red-500 text-white' : 'text-muted-foreground hover:bg-accent'}`}>
        Notifs <span className={`rounded-full px-1.5 text-[10px] font-bold ${unread ? 'bg-white text-red-600' : 'bg-muted'}`}>{unread > 99 ? '99+' : unread}</span>
      </button>
      {open && (
        <div className="fixed z-[90] w-96 max-w-[calc(100vw-16px)] rounded-lg border bg-popover shadow-xl" style={{ left: pos.left, top: pos.top }}>
          <div className="flex items-center justify-between gap-2 border-b px-3 py-2">
            <span className="text-sm font-semibold">Notifications</span>
            <span className="flex gap-3 text-xs">
              {unread > 0 && <button type="button" onClick={() => all('read')} className="text-muted-foreground hover:text-foreground hover:underline">Tout marquer comme lu</button>}
              {shown.length > 0 && <button type="button" onClick={() => all('clear')} className="text-muted-foreground hover:text-destructive hover:underline">Tout supprimer</button>}
            </span>
          </div>
          <div className="overflow-y-auto" style={{ maxHeight: Math.max(200, pos.maxH) }}>
            {shown.length === 0 && <p className="px-3 py-6 text-center text-sm text-muted-foreground">Rien pour l’instant.</p>}
            {shown.map((n) => {
              const isNew = isUnread(n, st)
              const href = n.accompaniment ? '/taches/accompagnements' : n.project_slug ? `/clients/${n.project_slug}/projets/${n.branch_id}${n.kind === 'alert' ? '' : `#comment-${n.id}`}` : '#'
              return (
                <div key={n.id} className={`group flex gap-2 border-b px-3 py-2 last:border-0 hover:bg-muted ${isNew ? 'bg-primary/5' : ''}`}>
                  <Link href={href} onClick={() => { setOpen(false); if (isNew) setOne(n.id, { read: true }) }} className="flex min-w-0 flex-1 gap-2">
                    <span className="mt-0.5">{n.kind === 'alert' ? <span className="flex h-6 w-6 items-center justify-center text-sm" aria-hidden>{n.icon}</span> : <PersonDot id={n.author_id} name={n.author} size={24} dot={10} />}</span>
                    <span className="min-w-0 flex-1 text-xs">
                      <span className="block">{n.kind === 'alert' ? <b>{n.title}</b> : <b>{n.author}</b>} {n.kind === 'alert' ? '' : n.kind === 'resolved' ? 'a traité ton commentaire ✓' : n.mentioned ? 't’a mentionné(e)' : 'a commenté'} · <span className="text-muted-foreground">{n.project_name ? `${n.project_name} › ` : ''}{n.branch_name}</span></span>
                      <span className="line-clamp-2 block text-muted-foreground">{n.body}</span>
                      <span className="block text-[10px] text-muted-foreground">{ago(n.created_at)}</span>
                    </span>
                  </Link>
                  <span className="flex shrink-0 flex-col items-end gap-1">
                    {isNew
                      ? <button type="button" title="Marquer comme lu" onClick={() => setOne(n.id, { read: true })} className="flex h-5 w-5 items-center justify-center rounded-full text-xs text-muted-foreground hover:bg-background hover:text-foreground"><span className="h-2 w-2 rounded-full bg-primary" /></button>
                      : <span className="h-5 w-5" />}
                    <button type="button" title="Supprimer" onClick={() => setOne(n.id, { dismissed: true, read: true })} className="h-5 w-5 rounded-full text-xs text-muted-foreground opacity-0 hover:bg-background hover:text-destructive group-hover:opacity-100">✕</button>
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
