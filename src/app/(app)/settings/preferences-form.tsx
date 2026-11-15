'use client'

import { useEffect, useState } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

type Theme = 'light' | 'dark' | 'system'
type DateFormat = 'fr' | 'iso'
type WeekStart = 'monday' | 'sunday'

export function PreferencesForm() {
  const [theme, setTheme] = useState<Theme>('system')
  const [dateFormat, setDateFormat] = useState<DateFormat>('fr')
  const [weekStart, setWeekStart] = useState<WeekStart>('monday')
  const [ready, setReady] = useState(false)

  useEffect(() => {
    const storedTheme = localStorage.getItem('timetrack-theme') as Theme | null
    const storedDate = localStorage.getItem('timetrack-date-format') as DateFormat | null
    const storedWeek = localStorage.getItem('timetrack-week-start') as WeekStart | null
    if (storedTheme === 'light' || storedTheme === 'dark' || storedTheme === 'system') setTheme(storedTheme)
    if (storedDate === 'fr' || storedDate === 'iso') setDateFormat(storedDate)
    if (storedWeek === 'monday' || storedWeek === 'sunday') setWeekStart(storedWeek)
    setReady(true)
  }, [])

  useEffect(() => {
    if (!ready) return
    localStorage.setItem('timetrack-theme', theme)
    localStorage.setItem('timetrack-date-format', dateFormat)
    localStorage.setItem('timetrack-week-start', weekStart)
    const dark = theme === 'dark' || (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches)
    document.documentElement.classList.toggle('dark', dark)
  }, [theme, dateFormat, weekStart, ready])

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Affichage et calendrier</CardTitle>
        <CardDescription>Ces préférences sont enregistrées dans ce navigateur.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-5 sm:grid-cols-3">
        <label className="space-y-2 text-sm font-medium">
          Thème
          <select value={theme} onChange={(event) => setTheme(event.target.value as Theme)} className="h-10 w-full rounded-md border bg-background px-3 font-normal">
            <option value="system">Système</option>
            <option value="light">Clair</option>
            <option value="dark">Sombre</option>
          </select>
        </label>
        <label className="space-y-2 text-sm font-medium">
          Format de date
          <select value={dateFormat} onChange={(event) => setDateFormat(event.target.value as DateFormat)} className="h-10 w-full rounded-md border bg-background px-3 font-normal">
            <option value="fr">JJ/MM/AAAA</option>
            <option value="iso">AAAA-MM-JJ</option>
          </select>
        </label>
        <label className="space-y-2 text-sm font-medium">
          Début de semaine
          <select value={weekStart} onChange={(event) => setWeekStart(event.target.value as WeekStart)} className="h-10 w-full rounded-md border bg-background px-3 font-normal">
            <option value="monday">Lundi</option>
            <option value="sunday">Dimanche</option>
          </select>
        </label>
      </CardContent>
    </Card>
  )
}
