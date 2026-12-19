'use client'
import { useEffect, useState } from 'react'
import { createBrowserClient } from '@/lib/supabase/client'
import { DEFAULT_WORK, type WorkPrefs } from '@/lib/reminders'
import { ReminderSettingsForm, useReminders } from './reminders'

/** Notification du navigateur (seulement si l'onglet du site est ouvert). */
async function webNotify(title: string, body: string) {
  if (typeof Notification === 'undefined') return
  let ok = Notification.permission === 'granted'
  if (!ok && Notification.permission === 'default') ok = (await Notification.requestPermission()) === 'granted'
  if (ok) new Notification(title, { body, icon: '/favicon.ico' })
}

/** Suit le chrono en cours (vérifié toutes les 30 s) et envoie les rappels. */
export function RemindersWatch() {
  const [client] = useState(() => createBrowserClient())
  const [since, setSince] = useState<number | null>(null)
  const [work, setWork] = useState<WorkPrefs | null>(null)
  useEffect(() => {
    let stop = false
    const go = async () => {
      const { data: { user } } = await client.auth.getUser()
      if (!user || stop) return
      const { data } = await client.from('time_entries').select('started_at').eq('user_id', user.id).is('ended_at', null).limit(1).maybeSingle()
      if (!stop) setSince(data?.started_at ? Date.parse(data.started_at) : null)
      const { data: p } = await client.rpc('get_preferences')
      if (!stop && p) setWork({ ...DEFAULT_WORK, ...Object.fromEntries(Object.entries(p).filter(([, v]) => v != null)) } as WorkPrefs)
    }
    go().catch(() => undefined)
    const t = setInterval(() => { go().catch(() => undefined) }, 30_000)
    const f = () => { go().catch(() => undefined) }
    window.addEventListener('focus', f)
    return () => { stop = true; clearInterval(t); window.removeEventListener('focus', f) }
  }, [client])
  useReminders(since, webNotify, work)
  return null
}

export function RemindersSettings() {
  const [denied, setDenied] = useState(false)
  useEffect(() => { setDenied(typeof Notification !== 'undefined' && Notification.permission === 'denied') }, [])
  return <ReminderSettingsForm test={async (t, b) => { await webNotify(t, b); setDenied(typeof Notification !== 'undefined' && Notification.permission === 'denied') }}
    warning={denied ? 'Les notifications sont bloquées pour ce site : autorise-les dans les réglages du navigateur (icône à gauche de l’adresse).' : null} />
}
