'use client'

import { useEffect, useState } from 'react'
import { createBrowserClient } from '@/lib/supabase/client'
import { FestiveSettings } from '@/components/festive-web'
import { RemindersSettings } from '@/components/reminders-web'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

type Theme = 'light' | 'dark' | 'system'
type DateFormat = 'fr' | 'iso'
type WeekDay = 'monday' | 'tuesday' | 'wednesday' | 'thursday' | 'friday' | 'saturday' | 'sunday'

const weekdays: { value: WeekDay; label: string }[] = [
  { value: 'monday', label: 'Lundi' },
  { value: 'tuesday', label: 'Mardi' },
  { value: 'wednesday', label: 'Mercredi' },
  { value: 'thursday', label: 'Jeudi' },
  { value: 'friday', label: 'Vendredi' },
  { value: 'saturday', label: 'Samedi' },
  { value: 'sunday', label: 'Dimanche' },
]

const defaults = {
  theme: 'system' as Theme,
  dateFormat: 'fr' as DateFormat,
  weekStart: 'monday' as WeekDay,
  weekEnd: 'friday' as WeekDay,
  dayStart: '08:30',
  dayEnd: '17:00',
}

export function PreferencesForm() {
  const [theme, setTheme] = useState<Theme>(defaults.theme)
  const [dateFormat, setDateFormat] = useState<DateFormat>(defaults.dateFormat)
  const [weekStart, setWeekStart] = useState<WeekDay>(defaults.weekStart)
  const [weekEnd, setWeekEnd] = useState<WeekDay>(defaults.weekEnd)
  const [dayStart, setDayStart] = useState(defaults.dayStart)
  const [dayEnd, setDayEnd] = useState(defaults.dayEnd)
  const [pauseStart, setPauseStart] = useState('')
  const [pauseEnd, setPauseEnd] = useState('')
  const [tauxHoraire, setTauxHoraire] = useState<string>('')
  const [ready, setReady] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)

  const supabase = createBrowserClient()

  function syncToLocalStorage(theme: string, dateFormat: string, weekStart: string, weekEnd: string, dayStart: string, dayEnd: string) {
    localStorage.setItem('timetrack-theme', theme)
    localStorage.setItem('timetrack-date-format', dateFormat)
    localStorage.setItem('timetrack-week-start', weekStart)
    localStorage.setItem('timetrack-week-end', weekEnd)
    localStorage.setItem('timetrack-day-start', dayStart)
    localStorage.setItem('timetrack-day-end', dayEnd)
  }

  // Charger depuis Supabase au montage
  useEffect(() => {
    async function load() {
      const { data: { session } } = await supabase.auth.getSession()
      if (!session) { setReady(true); return }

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

      if (res.ok) {
        const data = await res.json()
        if (data) {
          if (data.theme === 'light' || data.theme === 'dark' || data.theme === 'system') setTheme(data.theme)
          if (data.date_format === 'fr' || data.date_format === 'iso') setDateFormat(data.date_format)
          if (weekdays.some(d => d.value === data.week_start)) setWeekStart(data.week_start)
          if (weekdays.some(d => d.value === data.week_end)) setWeekEnd(data.week_end)
          if (data.day_start) setDayStart(data.day_start)
          if (data.day_end) setDayEnd(data.day_end)
          if (data.pause_start) setPauseStart(data.pause_start)
          if (data.pause_end) setPauseEnd(data.pause_end)
          if (data.taux_horaire != null) setTauxHoraire(String(data.taux_horaire))
          syncToLocalStorage(data.theme, data.date_format, data.week_start, data.week_end, data.day_start, data.day_end)
        }
      }
      setReady(true)
    }
    load()
  }, [])

  // Appliquer le thème localement
  useEffect(() => {
    if (!ready) return
    const dark = theme === 'dark' || (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches)
    document.documentElement.classList.toggle('dark', dark)
  }, [theme, ready])

  async function save() {
    setSaving(true)
    setSaved(false)

    const { data: { session } } = await supabase.auth.getSession()
    if (!session) { setSaving(false); setSaveError('Non authentifié'); return }

    // Sync localStorage pour que activity-calendar.tsx voie les nouvelles valeurs
    syncToLocalStorage(theme, dateFormat, weekStart, weekEnd, dayStart, dayEnd)

    const res = await fetch(
      `${process.env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/rpc/save_preferences`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'apikey': process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
          'Authorization': `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          p_theme: theme,
          p_date_format: dateFormat,
          p_week_start: weekStart,
          p_week_end: weekEnd,
          p_day_start: dayStart,
          p_day_end: dayEnd,
          p_pause_start: pauseStart,
          p_pause_end: pauseEnd,
          p_taux_horaire: tauxHoraire ? parseFloat(tauxHoraire.replace(',', '.')) : null,
        }),
      }
    )

    setSaving(false)
    if (!res.ok) {
      const body = await res.text()
      console.error('save_preferences rpc error:', res.status, body)
      setSaveError(`Erreur ${res.status} : ${body}`)
      return
    }
    setSaved(true)
    setSaveError(null)
    setTimeout(() => setSaved(false), 2000)
  }

  const selectClass = 'h-10 w-full rounded-md border bg-background px-3 font-normal'
  const timeClass = 'h-10 w-full rounded-md border bg-background px-3 font-normal'

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Affichage</CardTitle>
          <CardDescription>Personnalisez l&apos;apparence et le format des dates.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-5 sm:grid-cols-2">
          <label className="space-y-2 text-sm font-medium">
            Thème
            <select value={theme} onChange={e => setTheme(e.target.value as Theme)} className={selectClass}>
              <option value="system">Système</option>
              <option value="light">Clair</option>
              <option value="dark">Sombre</option>
            </select>
          </label>
          <label className="space-y-2 text-sm font-medium">
            Format de date
            <select value={dateFormat} onChange={e => setDateFormat(e.target.value as DateFormat)} className={selectClass}>
              <option value="fr">JJ/MM/AAAA</option>
              <option value="iso">AAAA-MM-JJ</option>
            </select>
          </label>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Calendrier et horaires de travail</CardTitle>
          <CardDescription>Définissez les jours et les heures habituels de votre semaine de travail.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-5 sm:grid-cols-2">
          <label className="space-y-2 text-sm font-medium">
            Premier jour de la semaine
            <select value={weekStart} onChange={e => setWeekStart(e.target.value as WeekDay)} className={selectClass}>
              {weekdays.map(d => <option key={d.value} value={d.value}>{d.label}</option>)}
            </select>
          </label>
          <label className="space-y-2 text-sm font-medium">
            Dernier jour de la semaine
            <select value={weekEnd} onChange={e => setWeekEnd(e.target.value as WeekDay)} className={selectClass}>
              {weekdays.map(d => <option key={d.value} value={d.value}>{d.label}</option>)}
            </select>
          </label>
          <label className="space-y-2 text-sm font-medium">
            Matin — début
            <input type="time" value={dayStart} onChange={e => setDayStart(e.target.value)} className={timeClass} />
          </label>
          <label className="space-y-2 text-sm font-medium">
            Matin — fin
            <input type="time" value={pauseStart} onChange={e => setPauseStart(e.target.value)} className={timeClass} />
          </label>
          <label className="space-y-2 text-sm font-medium">
            Après-midi — début
            <input type="time" value={pauseEnd} onChange={e => setPauseEnd(e.target.value)} className={timeClass} />
          </label>
          <label className="space-y-2 text-sm font-medium">
            Après-midi — fin
            <input type="time" value={dayEnd} onChange={e => setDayEnd(e.target.value)} className={timeClass} />
          </label>
          <p className="text-xs text-muted-foreground sm:col-span-2">
            Valeurs par défaut : du lundi au vendredi, de 08:30 à 17:00.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Facturation</CardTitle>
          <CardDescription>Votre taux horaire par défaut, utilisé pour calculer la rentabilité des clients.</CardDescription>
        </CardHeader>
        <CardContent>
          <label className="space-y-2 text-sm font-medium">
            Taux horaire (€/h HT)
            <div className="flex items-center gap-2">
              <input
                type="number"
                min="0"
                step="0.5"
                placeholder="ex : 85"
                value={tauxHoraire}
                onChange={e => setTauxHoraire(e.target.value)}
                className="h-10 w-40 rounded-md border bg-background px-3 font-normal"
              />
              <span className="text-sm text-muted-foreground">€/h</span>
            </div>
          </label>
        </CardContent>
      </Card>

      <div className="flex items-center gap-3">
        <button
          onClick={save}
          disabled={saving}
          className="inline-flex h-10 items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
        >
          {saving ? 'Enregistrement…' : 'Enregistrer'}
        </button>
        {saved && <span className="text-sm text-green-600">Préférences enregistrées ✓</span>}
        {saveError && <span className="text-sm text-red-600">{saveError}</span>}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Rappels</CardTitle>
          <CardDescription>Une notification pour penser à faire une pause, ou à lancer ton chrono. Sur le site, il faut garder un onglet ouvert.</CardDescription>
        </CardHeader>
        <CardContent><RemindersSettings /></CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Déco de fête</CardTitle>
          <CardDescription>Choisis ta déco : elle ne s&apos;affiche que pour toi. Sur le site et dans l&apos;application, le changement est immédiat.</CardDescription>
        </CardHeader>
        <CardContent><FestiveSettings /></CardContent>
      </Card>
    </div>
  )
}
