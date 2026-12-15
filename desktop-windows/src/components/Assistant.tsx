import { useEffect, useRef } from 'react'
import * as api from '../lib/api'
import { supabase } from '../lib/supabase'
import { useTimer } from '../lib/timer'

/**
 * Traitements de fond sans interface :
 *  - raccourci global ⌘/Ctrl + ⇧ + Espace : pause / reprise / relance de la dernier projet ;
 *  - rappel quand aucun timer n'a été lancé dans la journée ;
 *  - rappel quand un timer tourne depuis 3 h, 6 h… ;
 *  - alerte quand le projet en cours atteint 80 % puis 100 % de son temps alloué.
 */
export const SHORTCUT = 'CommandOrControl+Shift+Space'
export const SHORTCUT_LABEL = navigator.platform.toLowerCase().includes('mac') ? '⌘ ⇧ Espace' : 'Ctrl + Maj + Espace'
const LAST_BRANCH_KEY = 'tt_last_branch'
const ONCE_KEY = 'tt_notified'

function once(key: string): boolean {
  try {
    const seen = JSON.parse(localStorage.getItem(ONCE_KEY) ?? '{}') as Record<string, number>
    if (seen[key]) return false
    seen[key] = Date.now()
    const cutoff = Date.now() - 30 * 86400_000
    for (const k of Object.keys(seen)) if (seen[k] < cutoff) delete seen[k]
    localStorage.setItem(ONCE_KEY, JSON.stringify(seen))
    return true
  } catch {
    return true
  }
}

export async function notify(title: string, body: string) {
  try {
    const n = await import('@tauri-apps/plugin-notification')
    let ok = await n.isPermissionGranted()
    if (!ok) ok = (await n.requestPermission()) === 'granted'
    if (ok) n.sendNotification({ title, body })
  } catch { /* hors Tauri */ }
}

const DAY_IDX: Record<string, number> = { sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6 }
function hm(s: string): number {
  const [h, m] = s.split(':').map(Number)
  return (h || 0) * 60 + (m || 0)
}

export default function Assistant() {
  const timer = useTimer()
  const ref = useRef(timer)
  ref.current = timer

  // Mémorise le dernier projet lancé
  useEffect(() => {
    if (timer.active) {
      try { localStorage.setItem(LAST_BRANCH_KEY, JSON.stringify({ id: timer.active.branch_id, name: timer.active.branch_name })) } catch { /* */ }
    }
  }, [timer.active])

  // Raccourci global
  useEffect(() => {
    let disposed = false
    ;(async () => {
      try {
        const gs = await import('@tauri-apps/plugin-global-shortcut')
        if (await gs.isRegistered(SHORTCUT)) await gs.unregister(SHORTCUT)
        if (disposed) return
        await gs.register(SHORTCUT, async ev => {
          if (ev.state !== 'Pressed') return
          const t = ref.current
          if (t.active) {
            await t.pause()
            notify('⏸ Timer en pause', t.active.branch_name)
          } else if (t.paused) {
            await t.resume()
            notify('▶ Timer repris', t.paused.branchName)
          } else {
            try {
              const last = JSON.parse(localStorage.getItem(LAST_BRANCH_KEY) ?? 'null') as { id: string; name: string } | null
              if (last) {
                await t.start(last.id)
                notify('▶ Timer démarré', last.name)
              } else {
                notify('Sheb’app', 'Lance d\'abord un timer depuis un projet.')
              }
            } catch { /* */ }
          }
        })
      } catch (e) {
        console.warn('Raccourci global indisponible', e)
      }
    })()
    return () => {
      disposed = true
      import('@tauri-apps/plugin-global-shortcut').then(gs => gs.unregister(SHORTCUT)).catch(() => undefined)
    }
  }, [])

  // Nouveaux commentaires sur mes projets assignés et mentions (notification Mac), toutes les 20 s
  useEffect(() => {
    const KEY = 'tt_comments_seen_at'
    let since: string
    try { since = localStorage.getItem(KEY) ?? new Date().toISOString() } catch { since = new Date().toISOString() }
    async function poll() {
      try {
        const list = await api.getNewCommentsForMe(since)
        if (!list.length) return
        if (list.length <= 3) {
          for (const c of list) notify(c.resolved ? `✓ ${c.author} a traité ton commentaire · ${c.branch_name}` : c.mentioned ? `📣 ${c.author} t'a mentionné(e) · ${c.branch_name}` : `💬 ${c.author} · ${c.branch_name}`, c.body.length > 120 ? c.body.slice(0, 117) + '…' : c.body)
        } else {
          notify('💬 Nouveaux commentaires', `${list.length} nouveaux commentaires sur tes projets.`)
        }
        since = list[list.length - 1].created_at
        try { localStorage.setItem(KEY, since) } catch { /* */ }
      } catch { /* hors ligne */ }
    }
    try { localStorage.setItem(KEY, since) } catch { /* */ }
    poll()
    const id = window.setInterval(poll, 20 * 1000)
    // Instantané : dès qu'un commentaire est publié (Supabase Realtime) ; la vérification périodique reste en secours
    let timer: ReturnType<typeof setTimeout> | null = null
    const ch = supabase.channel('notif-instant').on('postgres_changes', { event: '*', schema: 'public', table: 'branch_comments' }, () => {
      if (timer) clearTimeout(timer); timer = setTimeout(poll, 300)
    }).subscribe()
    return () => { window.clearInterval(id); if (timer) clearTimeout(timer); supabase.removeChannel(ch) }
  }, [])

  // Rappels + alertes, chaque minute
  useEffect(() => {
    let stopped = false
    async function check() {
      const t = ref.current
      const now = new Date()
      const today = now.toISOString().slice(0, 10)

      if (t.active) {
        // Timer long
        const runH = (now.getTime() - new Date(t.active.started_at).getTime()) / 3600_000
        const step = Math.floor(runH / 3) * 3
        if (step >= 3 && once(`long:${t.active.id}:${step}`)) {
          notify(`⏱ Timer actif depuis ${step} h`, `Tu es toujours sur « ${t.active.branch_name} » ?`)
        }
        // Dépassement
        try {
          const u = await api.getBranchUsage(t.active.branch_id)
          if (u && u.allocated_hours > 0 && !stopped) {
            const pct = (u.logged_seconds / 3600 / u.allocated_hours) * 100
            if (pct >= 100 && once(`over100:${t.active.branch_id}`)) {
              notify('🔴 Temps alloué dépassé', `« ${t.active.branch_name} » (${t.active.project_name}) a atteint ${Math.round(pct)} % de son temps.`)
            } else if (pct >= 80 && pct < 100 && once(`over80:${t.active.branch_id}`)) {
              notify('🟠 80 % du temps alloué', `« ${t.active.branch_name} » (${t.active.project_name}) arrive au bout de son budget temps.`)
            }
          }
        } catch { /* réseau */ }
        return
      }

      // Rien lancé aujourd'hui
      if (t.paused) return
      try {
        const prefs = await api.getPreferences()
        const s = DAY_IDX[prefs.week_start] ?? 1
        const e = DAY_IDX[prefs.week_end] ?? 5
        const d = now.getDay()
        const workDay = s <= e ? d >= s && d <= e : d >= s || d <= e
        const mins = now.getHours() * 60 + now.getMinutes()
        const startM = hm(prefs.day_start)
        if (!workDay || mins < startM + 60 || mins > hm(prefs.day_end)) return
        const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate())
        const logged = await api.getMyLoggedSecondsSince(midnight)
        if (logged === 0 && once(`idle:${today}`)) {
          notify('👋 Aucun timer aujourd\'hui', `Tu n'as rien lancé depuis ${prefs.day_start}. Pense à démarrer ton timer (${SHORTCUT_LABEL}).`)
        }
      } catch { /* */ }
    }
    const first = setTimeout(check, 15_000)
    const id = setInterval(check, 60_000)
    return () => { stopped = true; clearTimeout(first); clearInterval(id) }
  }, [])

  return null
}
