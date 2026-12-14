import { PersonDot } from '@/components/avatars-context'
import Link from 'next/link'
import { getOverviewBranches } from '@/lib/reports'

/** Projets en retard ou à rendre dans les 7 prochains jours. */
export async function DueList() {
  const branches = await getOverviewBranches()
  const today = new Date(); today.setHours(0, 0, 0, 0)
  const days = (d: string) => Math.round((new Date(d + 'T00:00:00').getTime() - today.getTime()) / 86400_000)
  const list = branches
    .filter((b) => b.status !== 'completed' && b.due_date && days(b.due_date) <= 7)
    .sort((a, b) => a.due_date!.localeCompare(b.due_date!))
  if (!list.length) return null
  const fmt = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short' })
  return (
    <section className="space-y-2">
      <h2 className="text-sm font-medium uppercase tracking-wide text-muted-foreground">Échéances · en retard et 7 prochains jours</h2>
      <div className="divide-y rounded-lg border">
        {list.map((b) => {
          const n = days(b.due_date!)
          const late = n < 0
          const label = late ? `en retard · ${fmt.format(new Date(b.due_date + 'T00:00:00'))}` : n === 0 ? "aujourd'hui" : n === 1 ? 'demain' : fmt.format(new Date(b.due_date + 'T00:00:00'))
          const pct = b.allocated_hours > 0 ? Math.round((b.logged_seconds / 3600 / b.allocated_hours) * 100) : 0
          return (
            <Link key={b.id} href={`/clients/${b.project_slug}/projets/${b.id}`} className="flex items-center gap-3 px-4 py-2 text-sm hover:bg-muted/40">
              <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] ${late ? 'bg-red-100 text-red-700' : 'bg-muted'}`}>⚑ {label}</span>
              <span className="truncate font-medium">{b.name}</span>
              <span className="truncate text-muted-foreground">{b.project_name}</span>
              <span className="ml-auto flex items-center gap-1">
                {b.assignees.map((a) => <PersonDot key={a.id} id={a.id} name={a.name} color={a.color} size={18} dot={10} />)}
              </span>
              <span className="w-10 text-right font-mono text-xs text-muted-foreground">{pct}%</span>
            </Link>
          )
        })}
      </div>
    </section>
  )
}
