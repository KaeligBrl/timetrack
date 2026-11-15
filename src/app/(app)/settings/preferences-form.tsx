'use client'

import { useEffect, useState } from 'react'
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

export function PreferencesForm() {
  const [theme, setTheme] = useState<Theme>('system')
  const [dateFormat, setDateFormat] = useState<DateFormat>('fr')
  const [weekStart, setWeekStart] = useState<WeekDay>('monday')
  const [weekEnd, setWeekEnd] = useState<WeekDay>('friday')
  const [dayStart, setDayStart] = useState('08:30')
  const [dayEnd, setDayEnd] = useState('17:00')
  const [ready, setReady] = useState(false)

  useEffect(() => {
    const storedTheme = localStorage.getItem('timetrack-theme')
    const storedDate = localStorage.getItem('timetrack-date-format')
    const storedWeekStart = localStorage.getItem('timetrack-week-start')
    const storedWeekEnd = localStorage.getItem('timetrack-week-end')
    const storedDayStart = localStorage.getItem('timetrack-day-start')
    const storedDayEnd = localStorage.getItem('timetrack-day-end')
    if (storedTheme === 'light' || storedTheme === 'dark' || storedTheme === 'system') setTheme(storedTheme)
    if (storedDate === 'fr' || storedDate === 'iso') setDateFormat(storedDate)
    if (weekdays.some((day) => day.value === storedWeekStart)) setWeekStart(storedWeekStart as WeekDay)
    if (weekdays.some((day) => day.value === storedWeekEnd)) setWeekEnd(storedWeekEnd as WeekDay)
    if (storedDayStart && /^([01]\d|2[0-3]):[0-5]\d$/.test(storedDayStart)) setDayStart(storedDayStart)
    if (storedDayEnd && /^([01]\d|2[0-3]):[0-5]\d$/.test(storedDayEnd)) setDayEnd(storedDayEnd)
    setReady(true)
  }, [])

  useEffect(() => {
    if (!ready) return
    localStorage.setItem('timetrack-theme', theme)
    localStorage.setItem('timetrack-date-format', dateFormat)
    localStorage.setItem('timetrack-week-start', weekStart)
    localStorage.setItem('timetrack-week-end', weekEnd)
    localStorage.setItem('timetrack-day-start', dayStart)
    localStorage.setItem('timetrack-day-end', dayEnd)
    const dark = theme === 'dark' || (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches)
    document.documentElement.classList.toggle('dark', dark)
  }, [theme, dateFormat, weekStart, weekEnd, dayStart, dayEnd, ready])

  const selectClass = 'h-10 w-full rounded-md border bg-background px-3 font-normal'
  const timeClass = 'h-10 w-full rounded-md border bg-background px-3 font-normal'

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Affichage</CardTitle>
          <CardDescription>Personnalisez l’apparence et le format des dates.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-5 sm:grid-cols-2">
          <label className="space-y-2 text-sm font-medium">
            Thème
            <select value={theme} onChange={(event) => setTheme(event.target.value as Theme)} className={selectClass}>
              <option value="system">Système</option>
              <option value="light">Clair</option>
              <option value="dark">Sombre</option>
            </select>
          </label>
          <label className="space-y-2 text-sm font-medium">
            Format de date
            <select value={dateFormat} onChange={(event) => setDateFormat(event.target.value as DateFormat)} className={selectClass}>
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
            <select value={weekStart} onChange={(event) => setWeekStart(event.target.value as WeekDay)} className={selectClass}>
              {weekdays.map((day) => <option key={day.value} value={day.value}>{day.label}</option>)}
            </select>
          </label>
          <label className="space-y-2 text-sm font-medium">
            Dernier jour de la semaine
            <select value={weekEnd} onChange={(event) => setWeekEnd(event.target.value as WeekDay)} className={selectClass}>
              {weekdays.map((day) => <option key={day.value} value={day.value}>{day.label}</option>)}
            </select>
          </label>
          <label className="space-y-2 text-sm font-medium">
            Début de la journée
            <input type="time" value={dayStart} onChange={(event) => setDayStart(event.target.value)} className={timeClass} />
          </label>
          <label className="space-y-2 text-sm font-medium">
            Fin de la journée
            <input type="time" value={dayEnd} onChange={(event) => setDayEnd(event.target.value)} className={timeClass} />
          </label>
          <p className="text-xs text-muted-foreground sm:col-span-2">Valeurs par défaut : du lundi au vendredi, de 08:30 à 17:00. Les heures peuvent être réglées à la minute près, au format 24 h.</p>
        </CardContent>
      </Card>
    </div>
  )
}
