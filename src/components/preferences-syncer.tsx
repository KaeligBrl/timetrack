'use client'

import { useEffect } from 'react'
import { createBrowserClient } from '@/lib/supabase/client'

/**
 * Charge les préférences utilisateur depuis Supabase au montage
 * et les synchonise dans localStorage pour que les composants
 * (activity-calendar, etc.) les lisent directement.
 */
export function PreferencesSyncer() {
  useEffect(() => {
    const supabase = createBrowserClient()

    async function sync() {
      const { data: { session } } = await supabase.auth.getSession()
      if (!session) return

      const res = await fetch(
        `${process.env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/rpc/get_preferences`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'apikey': process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
            'Authorization': `Bearer ${session.access_token}`,
          },
          body: '{}',
        }
      )
      if (!res.ok) return
      const data = await res.json()

      if (!data) return

      if (data.theme)       localStorage.setItem('timetrack-theme', data.theme)
      if (data.date_format) localStorage.setItem('timetrack-date-format', data.date_format)
      if (data.week_start)  localStorage.setItem('timetrack-week-start', data.week_start)
      if (data.week_end)    localStorage.setItem('timetrack-week-end', data.week_end)
      if (data.day_start)   localStorage.setItem('timetrack-day-start', data.day_start)
      if (data.day_end)     localStorage.setItem('timetrack-day-end', data.day_end)

      // Appliquer le thème immédiatement
      const dark = data.theme === 'dark' ||
        (data.theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches)
      document.documentElement.classList.toggle('dark', dark)

      // Notifier les composants qui lisent localStorage (activity-calendar, etc.)
      window.dispatchEvent(new CustomEvent('timetrack-preferences-synced'))
    }

    sync()
  }, [])

  return null
}
