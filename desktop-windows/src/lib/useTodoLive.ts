import { useEffect, useRef } from 'react'
import { supabase } from './supabase'

const TABLES = ['tasks', 'task_members', 'appointments', 'appointment_members', 'quotes', 'task_statuses', 'task_priorities', 'task_clients', 'appointment_places', 'accompaniments', 'accompaniment_members']
let seq = 0

/** Recharge l'écran dès qu'un collègue modifie le To Do (Supabase Realtime, repli : toutes les 15 s). */
export function useTodoLive(reload: () => void) {
  const ref = useRef(reload)
  ref.current = reload
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null
    let poll: ReturnType<typeof setInterval> | null = null
    const refresh = () => { if (timer) clearTimeout(timer); timer = setTimeout(() => ref.current(), 400) }
    let ch = supabase.channel(`todo-live-${++seq}`)
    for (const table of TABLES) ch = ch.on('postgres_changes', { event: '*', schema: 'public', table }, refresh)
    ch.subscribe(status => {
      if (status === 'SUBSCRIBED') { if (poll) { clearInterval(poll); poll = null } }
      else if (!poll) poll = setInterval(() => ref.current(), 15000)
    })
    return () => { if (timer) clearTimeout(timer); if (poll) clearInterval(poll); supabase.removeChannel(ch) }
  }, [])
}
