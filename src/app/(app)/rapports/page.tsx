import { PersonDot } from '@/components/avatars-context'
import type { Metadata } from 'next'
import Link from 'next/link'
import { createServerClient } from '@/lib/supabase/server'
import { getOverviewBranches, getReportEntries, untypedClient } from '@/lib/reports'
import { HOURS_PER_DAY } from '@/lib/days'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

export const metadata: Metadata = { title: 'Rapports' }

type SP = { tab?: string; mois?: string; semaine?: string; client?: string }
const eur = (n: number) => new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(n)
const d1 = (n: number) => (Math.round(n * 10) / 10).toLocaleString('fr-FR')
const ym = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
const iso = (d: Date) => `${ym(d)}-${String(d.getDate()).padStart(2, '0')}`
function parseMonth(s: string | undefined, fallback: Date) {
  const m = /^(\d{4})-(\d{2})$/.exec(s ?? '')
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, 1) : fallback
}
const monthLabel = (d: Date) => { const s = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' }).format(d); return s[0].toUpperCase() + s.slice(1) }
const th = 'px-3 py-2 text-right text-[11px] font-medium uppercase tracking-wide text-muted-foreground first:text-left whitespace-nowrap'
const td = 'px-3 py-2 text-right whitespace-nowrap first:text-left'

export default async function RapportsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams
  const tab = sp.tab === 'charge' || sp.tab === 'facturation' ? sp.tab : 'rentabilite'
  const now = new Date()
  const tabs = [
    { id: 'rentabilite', label: '💶 Rentabilité' },
    { id: 'charge', label: '👥 Charge' },
    { id: 'facturation', label: '🧾 Facturation' },
  ]
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Rapports</h1>
        <p className="text-sm text-muted-foreground">Rentabilité, charge de l&apos;équipe et export de facturation</p>
      </div>
      <div className="inline-flex rounded-lg border bg-muted/40 p-1 text-sm">
        {tabs.map((t) => (
          <Link key={t.id} href={`/rapports?tab=${t.id}`} className={`rounded-md px-3 py-1 ${tab === t.id ? 'bg-background font-semibold shadow-sm' : 'text-muted-foreground'}`}>{t.label}</Link>
        ))}
      </div>
      {tab === 'rentabilite' && <Profitability month={parseMonth(sp.mois, new Date(now.getFullYear(), now.getMonth(), 1))} />}
      {tab === 'charge' && <Workload week={sp.semaine} />}
      {tab === 'facturation' && <Billing month={parseMonth(sp.mois, new Date(now.getFullYear(), now.getMonth() - 1, 1))} project={sp.client ?? 'all'} />}
    </div>
  )
}

function MonthNav({ month, tab, extra = '' }: { month: Date; tab: string; extra?: string }) {
  const prev = new Date(month.getFullYear(), month.getMonth() - 1, 1)
  const next = new Date(month.getFullYear(), month.getMonth() + 1, 1)
  return (
    <div className="flex items-center gap-3">
      <Link href={`/rapports?tab=${tab}&mois=${ym(prev)}${extra}`} className="rounded px-2 py-1 hover:bg-muted">‹</Link>
      <strong className="min-w-40 text-center">{monthLabel(month)}</strong>
      <Link href={`/rapports?tab=${tab}&mois=${ym(next)}${extra}`} className="rounded px-2 py-1 hover:bg-muted">›</Link>
    </div>
  )
}

async function Profitability({ month }: { month: Date }) {
  const supabase = await createServerClient()
  const [entries, branches, { data: prefs }] = await Promise.all([
    getReportEntries(month, new Date(month.getFullYear(), month.getMonth() + 1, 1)),
    getOverviewBranches(),
    supabase.rpc('get_preferences'),
  ])
  const taux = ((prefs as Record<string, unknown> | null)?.taux_horaire as number | null) ?? null
  const target = taux != null ? taux * HOURS_PER_DAY : null
  const ids = new Set<string>([...entries.map((e) => e.project_id), ...branches.map((b) => b.project_id)])
  const rows = [...ids].map((pid) => {
    const own = branches.filter((b) => b.project_id === pid)
    const ref = entries.find((e) => e.project_id === pid)
    const name = own[0]?.project_name ?? ref?.project_name ?? '—'
    const slug = own[0]?.project_slug ?? null
    const tjm = own[0]?.project_tjm ?? ref?.project_tjm ?? null
    const monthH = entries.filter((e) => e.project_id === pid).reduce((s, e) => s + e.duration_seconds, 0) / 3600
    const budget = own.reduce((s, b) => s + (b.budget_ht ?? 0), 0)
    const totalH = own.filter((b) => b.budget_ht != null).reduce((s, b) => s + b.logged_seconds, 0) / 3600
    const alloc = own.reduce((s, b) => s + b.allocated_hours, 0)
    const allH = own.reduce((s, b) => s + b.logged_seconds, 0) / 3600
    const monthJ = monthH / HOURS_PER_DAY
    const value = tjm != null ? monthJ * tjm : null
    const cost = taux != null ? monthH * taux : null
    return { pid, name, slug, tjm, monthJ, value, cost, margin: value != null && cost != null ? value - cost : null,
      budget, totalJ: totalH / HOURS_PER_DAY, conso: alloc > 0 ? Math.round((allH / alloc) * 100) : null,
      eff: budget > 0 && totalH > 0 ? budget / (totalH / HOURS_PER_DAY) : null }
  }).filter((r) => r.monthJ > 0 || r.budget > 0).sort((a, b) => b.monthJ - a.monthJ)
  const tone = (v: number | null, ref: number | null) => (v == null || ref == null ? '' : v >= ref ? 'text-green-600' : 'text-red-600')

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <MonthNav month={month} tab="rentabilite" />
        {taux == null && <span className="text-xs text-muted-foreground">Renseignez votre taux horaire dans Paramètres pour voir coût et marge.</span>}
      </div>
      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-sm">Par client</CardTitle></CardHeader>
        <CardContent className="overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead className="border-b"><tr>{['Client', 'Jours (mois)', 'Facturable au TJM', 'Coût interne', 'Marge', 'Budget devis', 'Jours passés (total)', 'Consommé', 'Taux effectif'].map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
            <tbody>
              {rows.length === 0 && <tr><td colSpan={9} className="px-3 py-4 text-muted-foreground">Aucune donnée.</td></tr>}
              {rows.map((r) => (
                <tr key={r.pid} className="border-b last:border-0">
                  <td className={`${td} font-medium`}>{r.slug ? <Link href={`/clients/${r.slug}`} className="hover:underline">{r.name}</Link> : r.name}{r.tjm != null && <span className="text-xs text-muted-foreground"> · TJM {eur(r.tjm)}</span>}</td>
                  <td className={td}>{d1(r.monthJ)} j</td>
                  <td className={td}>{r.value != null ? eur(r.value) : '—'}</td>
                  <td className={td}>{r.cost != null ? eur(r.cost) : '—'}</td>
                  <td className={`${td} ${tone(r.margin, 0)}`}>{r.margin != null ? eur(r.margin) : '—'}</td>
                  <td className={td}>{r.budget > 0 ? eur(r.budget) : '—'}</td>
                  <td className={td}>{r.budget > 0 ? `${d1(r.totalJ)} j` : '—'}</td>
                  <td className={td}>{r.conso != null ? `${r.conso} %` : '—'}</td>
                  <td className={`${td} ${tone(r.eff, target)}`}>{r.eff != null ? `${eur(r.eff)}/j` : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
      <p className="text-xs text-muted-foreground">Facturable = jours du mois × TJM du client. Taux effectif = budget devis ÷ jours réellement passés{target != null ? ` (vert : au-dessus de votre taux cible de ${eur(target)}/j)` : ''}.</p>
    </div>
  )
}

async function Workload({ week }: { week?: string }) {
  const base = week && /^\d{4}-\d{2}-\d{2}$/.test(week) ? new Date(week + 'T00:00:00') : new Date()
  const start = new Date(base.getFullYear(), base.getMonth(), base.getDate())
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7))
  const end = new Date(start); end.setDate(end.getDate() + 7)
  const last = new Date(end); last.setDate(last.getDate() - 1)
  const prev = new Date(start); prev.setDate(prev.getDate() - 7)

  const sb = await untypedClient()
  const supabase = await createServerClient()
  const [branches, entries, { data: profs }, { data: prefs }] = await Promise.all([
    getOverviewBranches(), getReportEntries(start, end),
    sb.from('profiles').select('id, first_name, last_name, full_name, email, color'),
    supabase.rpc('get_preferences'),
  ])
  const DAY: Record<string, number> = { sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6 }
  const p = (prefs ?? {}) as Record<string, string>
  const s0 = DAY[p.week_start] ?? 1, e0 = DAY[p.week_end] ?? 5
  const capacity = ((e0 - s0 + 7) % 7) + 1
  const todayIso = iso(new Date())
  const users = ((profs ?? []) as { id: string; first_name: string | null; last_name: string | null; full_name: string | null; email: string | null; color: string | null }[])
  const rows = users.map((u) => {
    const name = [u.first_name, u.last_name].filter(Boolean).join(' ') || u.full_name || u.email || 'Membre'
    const doneJ = entries.filter((e) => e.user_id === u.id).reduce((s, e) => s + e.duration_seconds, 0) / 3600 / HOURS_PER_DAY
    const mine = branches.filter((b) => b.status !== 'completed' && b.assignees.some((a) => a.id === u.id))
    const share = (b: (typeof branches)[number]) => Math.max(0, b.allocated_hours - b.logged_seconds / 3600) / HOURS_PER_DAY / Math.max(1, b.assignees.length)
    const due = mine.filter((b) => b.due_date && b.due_date <= iso(last))
    return { id: u.id, name, color: u.color, doneJ, plannedJ: due.reduce((s, b) => s + share(b), 0), backlogJ: mine.reduce((s, b) => s + share(b), 0), tasks: mine.length, due }
  }).sort((a, b) => b.plannedJ - a.plannedJ)
  const fmt = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short' })

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <Link href={`/rapports?tab=charge&semaine=${iso(prev)}`} className="rounded px-2 py-1 hover:bg-muted">‹</Link>
        <strong>Semaine du {fmt.format(start)} au {fmt.format(last)}</strong>
        <Link href={`/rapports?tab=charge&semaine=${iso(end)}`} className="rounded px-2 py-1 hover:bg-muted">›</Link>
        <Link href="/rapports?tab=charge" className="text-sm text-muted-foreground hover:underline">Cette semaine</Link>
        <span className="ml-auto text-xs text-muted-foreground">Disponibilité : {capacity} j / semaine</span>
      </div>
      <Card>
        <CardContent className="space-y-5 pt-5">
          {rows.map((r) => {
            const over = r.plannedJ > capacity
            const pct = Math.min(100, Math.round((r.plannedJ / capacity) * 100))
            return (
              <div key={r.id} className="space-y-1.5">
                <div className="flex items-center gap-3">
                  <PersonDot id={r.id} name={r.name} color={r.color} size={28} dot={12} />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium">{r.name}</p>
                    <p className="text-xs text-muted-foreground">{r.tasks} projet(s) actif(s) · reste à faire au total {d1(r.backlogJ)} j</p>
                  </div>
                  <div className="text-right">
                    <p className={`font-mono text-sm font-semibold ${over ? 'text-red-600' : ''}`}>{d1(r.plannedJ)} / {capacity} j prévus</p>
                    <p className="text-xs text-muted-foreground">{d1(r.doneJ)} j saisis cette semaine</p>
                  </div>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-muted"><div className={`h-full ${over ? 'bg-red-500' : 'bg-primary'}`} style={{ width: `${pct}%` }} /></div>
                {over && <p className="text-xs text-red-600">⚠ Surcharge : {d1(r.plannedJ - capacity)} j de trop pour les échéances de la semaine</p>}
                {r.due.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {r.due.map((b) => <span key={b.id} className={`rounded-full px-2 py-0.5 text-[11px] ${b.due_date! < todayIso ? 'bg-red-100 text-red-700' : 'bg-muted'}`}>⚑ {b.name} · {b.project_name}</span>)}
                  </div>
                )}
              </div>
            )
          })}
        </CardContent>
      </Card>
      <p className="text-xs text-muted-foreground">« Prévu » = temps restant des projets assignés dont l&apos;échéance tombe cette semaine (ou est dépassée), réparti entre les personnes assignées.</p>
    </div>
  )
}

async function Billing({ month, project }: { month: Date; project: string }) {
  const entries = await getReportEntries(month, new Date(month.getFullYear(), month.getMonth() + 1, 1))
  const projects = [...new Map(entries.map((e) => [e.project_id, e.project_name])).entries()].sort((a, b) => a[1].localeCompare(b[1]))
  const list = entries.filter((e) => project === 'all' || e.project_id === project)
  const groups = new Map<string, { name: string; tjm: number | null; s: number }>()
  for (const e of list) {
    const g = groups.get(e.project_id) ?? { name: e.project_name, tjm: e.project_tjm, s: 0 }
    g.s += e.duration_seconds
    groups.set(e.project_id, g)
  }
  const extra = project !== 'all' ? `&client=${project}` : ''
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <MonthNav month={month} tab="facturation" extra={extra} />
        <form className="flex items-center gap-2" action="/rapports">
          <input type="hidden" name="tab" value="facturation" />
          <input type="hidden" name="mois" value={ym(month)} />
          <select name="client" defaultValue={project} className="h-9 rounded-md border border-input bg-transparent px-2 text-sm">
            <option value="all">Tous les clients</option>
            {projects.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select>
          <button type="submit" className="text-sm font-medium hover:underline">Filtrer</button>
        </form>
        <a href={`/api/facturation?mois=${ym(month)}&client=${encodeURIComponent(project)}`} className="ml-auto inline-flex h-9 items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:opacity-90">⤓ Export CSV</a>
      </div>
      <Card>
        <CardContent className="overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead className="border-b"><tr>{['Client', 'Heures', 'Jours', 'Montant HT (TJM)'].map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
            <tbody>
              {groups.size === 0 && <tr><td colSpan={4} className="px-3 py-4 text-muted-foreground">Aucune session ce mois-ci.</td></tr>}
              {[...groups.entries()].map(([pid, g]) => {
                const j = g.s / 3600 / HOURS_PER_DAY
                return (
                  <tr key={pid} className="border-b last:border-0">
                    <td className={`${td} font-medium`}>{g.name}</td>
                    <td className={td}>{d1(g.s / 3600)} h</td>
                    <td className={td}>{d1(j)} j</td>
                    <td className={td}>{g.tjm != null ? eur(j * g.tjm) : '— (TJM non renseigné)'}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </CardContent>
      </Card>
      <p className="text-xs text-muted-foreground">{list.length} session(s) · le détail (date, projet, personne, note) est dans l&apos;export CSV. TJM : Fiche client sur la page du client.</p>
    </div>
  )
}
