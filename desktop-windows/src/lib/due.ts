/** Échéance « AAAA-MM-JJ » → libellé court + retard éventuel. */
export function dueInfo(due: string | null | undefined, done = false): { label: string; late: boolean; days: number } | null {
  if (!due) return null
  const [y, m, d] = due.split('-').map(Number)
  const date = new Date(y, m - 1, d)
  const today = new Date(); today.setHours(0, 0, 0, 0)
  const days = Math.round((date.getTime() - today.getTime()) / 86400_000)
  const fmt = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short' }).format(date)
  const label = done ? fmt : days < 0 ? `en retard · ${fmt}` : days === 0 ? "aujourd'hui" : days === 1 ? 'demain' : fmt
  return { label, late: !done && days < 0, days }
}
