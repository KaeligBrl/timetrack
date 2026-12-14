'use server'
import { createServerClient } from '@/lib/supabase/server'
import { loadNotifications, loadNotifState, markAll, setNotifState, type NotifItem } from '@/lib/notifications'

export type NotifStateJson = { readAt: string | null; clearedAt: string | null; read: string[]; dismissed: string[] }

async function ctx() {
  const supabase = await createServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return { db: supabase as any, uid: user?.id ?? null }
}

export async function getNotificationsAction(): Promise<{ items: NotifItem[]; state: NotifStateJson }> {
  const { db, uid } = await ctx()
  if (!uid) return { items: [], state: { readAt: null, clearedAt: null, read: [], dismissed: [] } }
  const [items, st] = await Promise.all([loadNotifications(db, uid), loadNotifState(db, uid)])
  return { items, state: { readAt: st.readAt, clearedAt: st.clearedAt, read: [...st.read], dismissed: [...st.dismissed] } }
}

export async function setNotifStateAction(commentId: string, patch: { read?: boolean; dismissed?: boolean }): Promise<void> {
  const { db, uid } = await ctx()
  if (uid) await setNotifState(db, uid, commentId, patch)
}

export async function markAllNotificationsAction(what: 'read' | 'clear'): Promise<void> {
  const { db, uid } = await ctx()
  if (uid) await markAll(db, uid, what)
}
