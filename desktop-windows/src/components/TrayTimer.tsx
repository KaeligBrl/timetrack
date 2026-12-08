import { useEffect, useRef } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import { useTimer } from '../lib/timer'

const short = (s: number) => {
  const sec = Math.max(0, Math.floor(s))
  const h = Math.floor(sec / 3600)
  const m = Math.floor((sec % 3600) / 60)
  return `${h}:${String(m).padStart(2, '0')}`
}

/** Affiche le chrono en cours dans la barre des menus (Mac) / zone de notification (Windows). */
export default function TrayTimer() {
  const { active, paused, elapsed, pause, resume, stop } = useTimer()
  const last = useRef<string>('')

  // Le texte ne change qu'à la minute : on n'appelle le natif que si besoin.
  useEffect(() => {
    let payload: { title: string | null; tooltip: string | null; paused: boolean }
    if (active) {
      payload = { title: `⏱ ${short(elapsed)}`, tooltip: `${active.project_name} · ${active.branch_name}`, paused: false }
    } else if (paused) {
      payload = { title: `⏸ ${short(paused.accumulated)}`, tooltip: `En pause · ${paused.projectName} · ${paused.branchName}`, paused: true }
    } else {
      payload = { title: null, tooltip: null, paused: false }
    }
    const key = JSON.stringify(payload)
    if (key === last.current) return
    last.current = key
    invoke('set_tray_timer', payload).catch(() => undefined)
  }, [active, paused, elapsed])

  // Actions du menu de la barre des menus.
  const handlers = useRef({ pause, resume, stop, isPaused: !!paused })
  handlers.current = { pause, resume, stop, isPaused: !!paused }
  useEffect(() => {
    const unlisten = listen<string>('tray-timer', e => {
      const h = handlers.current
      if (e.payload === 'stop') h.stop()
      else if (e.payload === 'toggle') (h.isPaused ? h.resume() : h.pause())
    })
    return () => { unlisten.then(f => f()) }
  }, [])

  // Retirer l'icône si l'utilisateur se déconnecte.
  useEffect(() => () => { invoke('set_tray_timer', { title: null, tooltip: null, paused: false }).catch(() => undefined) }, [])

  return null
}
