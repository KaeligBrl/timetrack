'use client'
import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { createBrowserClient } from '@/lib/supabase/client'

const TABLES = ['tasks', 'task_members', 'appointments', 'appointment_members', 'quotes', 'task_statuses', 'task_priorities', 'task_clients', 'appointment_places', 'accompaniments', 'accompaniment_members']

/** Rafraîchit l'écran To Do dès qu'un collègue modifie quelque chose (Supabase Realtime, repli : toutes les 15 s). */
export function TodoLive() {
  const router = useRouter()
  useEffect(() => {
    const supabase = createBrowserClient()
    let timer: ReturnType<typeof setTimeout> | null = null
    let poll: ReturnType<typeof setInterval> | null = null
    // Regroupe les rafales (ex. tâche + équipe) en un seul rafraîchissement
    const refresh = () => { if (timer) clearTimeout(timer); timer = setTimeout(() => router.refresh(), 400) }
    let ch = supabase.channel('todo-live')
    for (const table of TABLES) ch = ch.on('postgres_changes', { event: '*', schema: 'public', table }, refresh)
    ch.subscribe((status) => {
      if (status === 'SUBSCRIBED') { if (poll) { clearInterval(poll); poll = null } }
      else if (!poll) poll = setInterval(() => router.refresh(), 15000)
    })
    return () => { if (timer) clearTimeout(timer); if (poll) clearInterval(poll); supabase.removeChannel(ch) }
  }, [router])
  return null
}
