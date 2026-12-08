import { useEffect, useRef } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import { useTimer } from '../lib/timer'

const clock = (s: number) => {
  const sec = Math.max(0, Math.floor(s))
  const p = (n: number) => String(n).padStart(2, '0')
  return `${Math.floor(sec / 3600)}:${p(Math.floor((sec % 3600) / 60))}:${p(sec % 60)}`
}

/** Affiche le chrono en cours dans la barre des menus (Mac) / zone de notification (Windows). */
export default function TrayTimer() {
  const { active, paused, elapsed, pause, resume, stop } = useTimer()
  const last = useRef<string>('')

  // Le natif compte les secondes seul ; on ne lui renvoie la valeur qu'aux
  // changements d'état et une fois par minute (recalage après une mise en veille).
  const minute = Math.floor(elapsed / 60)
  useEffect(() => {
    const payload = active
      ? { title: null, tooltip: `${active.project_name} · ${active.branch_name}`, paused: false, elapsed: Math.floor(elapsed) }
      : paused
        ? { title: `⏸ ${clock(paused.accumulated)}`, tooltip: `En pause · ${paused.projectName} · ${paused.branchName}`, paused: true, elapsed: null }
        : { title: null, tooltip: null, paused: false, elapsed: null }
    const key = JSON.stringify({ ...payload, elapsed: active ? `${active.id}:${minute}:${elapsed > 0}` : null })
    if (key === last.current) return
    last.current = key
    invoke('set_tray_timer', payload).catch(() => undefined)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, paused, minute, elapsed > 0])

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
  useEffect(() => () => { invoke('set_tray_timer', { title: null, tooltip: null, paused: false, elapsed: null }).catch(() => undefined) }, [])

  return null
}
