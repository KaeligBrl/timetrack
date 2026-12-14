'use server'
import { createServerClient } from '@/lib/supabase/server'
import { loadNotifications, type NotifItem } from '@/lib/notifications'

export async function getNotificationsAction(): Promise<{ items: NotifItem[]; readAt: string | null }> {
  const supabase = await createServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { items: [], readAt: null }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = supabase as any
  const [items, { data: p }] = await Promise.all([
    loadNotifications(db, user.id),
    db.from('profiles').select('notifications_read_at').eq('id', user.id).maybeSingle(),
  ])
  return { items, readAt: (p?.notifications_read_at as string | null) ?? null }
}

export async function markNotificationsReadAction(): Promise<string> {
  const supabase = await createServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  const now = new Date().toISOString()
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  if (user) await (supabase as any).from('profiles').update({ notifications_read_at: now }).eq('id', user.id)
  return now
}
