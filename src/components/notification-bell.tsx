'use client'
import Link from 'next/link'
import { useCallback, useEffect, useRef, useState } from 'react'
import { createBrowserClient } from '@/lib/supabase/client'
import { ago, unreadCount, type NotifItem } from '@/lib/notifications'
import { PersonDot } from '@/components/avatars-context'
import { getNotificationsAction, markNotificationsReadAction } from '@/app/(app)/notifications-actions'

/** Centre de notifications : commentaires sur mes projets et mentions, en direct. */
export function NotificationBell() {
  const [items, setItems] = useState<NotifItem[]>([])
  const [readAt, setReadAt] = useState<string | null>(null)
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)

  const load = useCallback(async () => {
    try { const r = await getNotificationsAction(); setItems(r.items); setReadAt(r.readAt) } catch { /* hors ligne */ }
  }, [])

  useEffect(() => {
    load()
    const poll = setInterval(load, 60_000)
    const supabase = createBrowserClient()
    const ch = supabase.channel('notif-bell').on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'branch_comments' }, () => load()).subscribe()
    return () => { clearInterval(poll); supabase.removeChannel(ch) }
  }, [load])

  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [open])

  const unread = unreadCount(items, readAt)
  async function markRead() { setReadAt(await markNotificationsReadAction()) }

  return (
    <div ref={box} className="relative">
      <button type="button" onClick={() => setOpen(!open)} title="Notifications"
        className="relative flex h-8 w-8 items-center justify-center rounded-md hover:bg-accent">
        <span className="text-base">🔔</span>
        {unread > 0 && <span className="absolute -right-1 -top-1 min-w-[18px] rounded-full bg-red-500 px-1 text-center text-[10px] font-semibold leading-[18px] text-white">{unread > 99 ? '99+' : unread}</span>}
      </button>
      {open && (
        <div className="absolute left-0 top-full z-50 mt-2 w-80 rounded-lg border bg-popover shadow-xl">
          <div className="flex items-center justify-between border-b px-3 py-2">
            <span className="text-sm font-semibold">Notifications</span>
            {unread > 0 && <button type="button" onClick={markRead} className="text-xs text-muted-foreground hover:text-foreground hover:underline">Tout marquer comme lu</button>}
          </div>
          <div className="max-h-[420px] overflow-y-auto">
            {items.length === 0 && <p className="px-3 py-6 text-center text-sm text-muted-foreground">Rien pour l’instant.</p>}
            {items.map((n) => {
              const isNew = !readAt || n.created_at > readAt
              const href = n.project_slug ? `/clients/${n.project_slug}/projets/${n.branch_id}` : '#'
              return (
                <Link key={n.id} href={href} onClick={() => setOpen(false)}
                  className={`flex gap-2 border-b px-3 py-2 last:border-0 hover:bg-muted ${isNew ? 'bg-primary/5' : ''}`}>
                  <span className="mt-0.5"><PersonDot id={n.author_id} name={n.author} size={24} dot={10} /></span>
                  <span className="min-w-0 flex-1 text-xs">
                    <span className="block"><b>{n.author}</b> {n.mentioned ? 't’a mentionné(e)' : 'a commenté'} · <span className="text-muted-foreground">{n.project_name ? `${n.project_name} › ` : ''}{n.branch_name}</span></span>
                    <span className="line-clamp-2 block text-muted-foreground">{n.body}</span>
                    <span className="block text-[10px] text-muted-foreground">{ago(n.created_at)}</span>
                  </span>
                  {isNew && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-primary" />}
                </Link>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
