import { useEffect, useMemo, useState } from 'react'
import * as api from '../lib/api'
import type { Member } from '../lib/types'
import { displayName } from '../lib/types'
import { HOURS_PER_DAY } from '../lib/days'
import { billingCsv, billingPdf, monthLabel, saveFile } from '../lib/billing'
import { Avatar, BudgetBar, Card, SectionLabel, Spinner } from '../components/ui'

type Tab = 'renta' | 'charge' | 'billing'

const eur = (n: number) => new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(n)
const d1 = (n: number) => (Math.round(n * 10) / 10).toLocaleString('fr-FR')
const monthStart = (d: Date) => new Date(d.getFullYear(), d.getMonth(), 1)
const addMonths = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth() + n, 1)

export default function ReportsPage() {
  const [tab, setTab] = useState<Tab>('renta')
  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Rapports</h1>
          <p className="muted">Rentabilité, charge de l'équipe et export de facturation</p>
        </div>
      </div>
      <div className="tabs">
        <button className={tab === 'renta' ? 'on' : ''} onClick={() => setTab('renta')}>💶 Rentabilité</button>
        <button className={tab === 'charge' ? 'on' : ''} onClick={() => setTab('charge')}>👥 Charge</button>
        <button className={tab === 'billing' ? 'on' : ''} onClick={() => setTab('billing')}>🧾 Facturation</button>
      </div>
      {tab === 'renta' && <Profitability />}
      {tab === 'charge' && <Workload />}
      {tab === 'billing' && <Billing />}
    </div>
  )
}

function MonthNav({ month, setMonth }: { month: Date; setMonth: (d: Date) => void }) {
  return (
    <div className="row gap8 align-center">
      <button className="icon-btn" onClick={() => setMonth(addMonths(month, -1))}>‹</button>
      <strong className="month-label">{monthLabel(month)}</strong>
      <button className="icon-btn" onClick={() => setMonth(addMonths(month, 1))}>›</button>
    </div>
  )
}

// ── Rentabilité ───────────────────────────────────────────────────────────────

function Profitability() {
  const [month, setMonth] = useState(() => monthStart(new Date()))
  const [entries, setEntries] = useState<api.ReportEntry[]>([])
  const [branches, setBranches] = useState<api.OverviewBranch[]>([])
  const [taux, setTaux] = useState<number | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    Promise.all([api.getOverviewBranches(), api.getPreferences()]).then(([b, p]) => {
      setBranches(b); setTaux(p.taux_horaire ?? null)
    }).catch(() => undefined)
  }, [])

  useEffect(() => {
    setLoading(true)
    api.getReportEntries(month, addMonths(month, 1)).then(setEntries).catch(() => setEntries([])).finally(() => setLoading(false))
  }, [month])

  const rows = useMemo(() => {
    const ids = new Set<string>([...entries.map(e => e.project_id), ...branches.map(b => b.project_id)])
    return [...ids].map(pid => {
      const own = branches.filter(b => b.project_id === pid)
      const name = own[0]?.project_name ?? entries.find(e => e.project_id === pid)?.project_name ?? '—'
      const tjm = own[0]?.project_tjm ?? entries.find(e => e.project_id === pid)?.project_tjm ?? null
      const monthH = entries.filter(e => e.project_id === pid).reduce((s, e) => s + e.duration_seconds, 0) / 3600
      const budget = own.reduce((s, b) => s + (b.budget_ht ?? 0), 0)
      const totalH = own.filter(b => b.budget_ht != null).reduce((s, b) => s + b.logged_seconds, 0) / 3600
      const alloc = own.reduce((s, b) => s + b.allocated_hours, 0)
      const allH = own.reduce((s, b) => s + b.logged_seconds, 0) / 3600
      const monthJ = monthH / HOURS_PER_DAY
      const value = tjm != null ? monthJ * tjm : null
      const cost = taux != null ? monthH * taux : null
      return {
        pid, name, tjm, monthJ, value, cost, margin: value != null && cost != null ? value - cost : null,
        budget, totalJ: totalH / HOURS_PER_DAY, conso: alloc > 0 ? Math.round((allH / alloc) * 100) : null,
        effective: budget > 0 && totalH > 0 ? budget / (totalH / HOURS_PER_DAY) : null,
      }
    }).filter(r => r.monthJ > 0 || r.budget > 0).sort((a, b) => b.monthJ - a.monthJ)
  }, [entries, branches, taux])

  const targetDay = taux != null ? taux * HOURS_PER_DAY : null
  const tone = (v: number | null, ref: number | null) => v == null || ref == null ? '' : v >= ref ? 'text-green' : 'text-red'

  return (
    <div className="stack16">
      <div className="row"><MonthNav month={month} setMonth={setMonth} /><div className="spacer" />
        {taux == null && <span className="muted tiny-11">Renseignez votre taux horaire dans Paramètres pour voir coût et marge.</span>}
      </div>
      {loading ? <Spinner /> : (
        <Card>
          <SectionLabel>Par client</SectionLabel>
          <div className="table-wrap">
            <table className="report-table">
              <thead><tr>
                <th>Client</th><th>Jours (mois)</th><th>Facturable au TJM</th><th>Coût interne</th><th>Marge</th>
                <th>Budget devis</th><th>Jours passés (total)</th><th>Consommé</th><th>Taux effectif</th>
              </tr></thead>
              <tbody>
                {rows.length === 0 && <tr><td colSpan={9} className="muted">Aucune donnée.</td></tr>}
                {rows.map(r => (
                  <tr key={r.pid}>
                    <td className="strong">{r.name}{r.tjm != null && <span className="muted tiny-11"> · TJM {eur(r.tjm)}</span>}</td>
                    <td>{d1(r.monthJ)} j</td>
                    <td>{r.value != null ? eur(r.value) : '—'}</td>
                    <td>{r.cost != null ? eur(r.cost) : '—'}</td>
                    <td className={tone(r.margin, 0)}>{r.margin != null ? eur(r.margin) : '—'}</td>
                    <td>{r.budget > 0 ? eur(r.budget) : '—'}</td>
                    <td>{r.budget > 0 ? `${d1(r.totalJ)} j` : '—'}</td>
                    <td>{r.conso != null ? `${r.conso} %` : '—'}</td>
                    <td className={tone(r.effective, targetDay)}>{r.effective != null ? `${eur(r.effective)}/j` : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <span className="muted tiny-11">Facturable = jours du mois × TJM du client. Taux effectif = budget devis ÷ jours réellement passés{targetDay != null ? ` (vert : au-dessus de votre taux cible de ${eur(targetDay)}/j)` : ''}.</span>
        </Card>
      )}
    </div>
  )
}

// ── Charge de l'équipe ────────────────────────────────────────────────────────

const DAY_IDX: Record<string, number> = { sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6 }

function startOfWeek(d: Date) {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7))
  return x
}

function Workload() {
  const [week, setWeek] = useState(() => startOfWeek(new Date()))
  const [users, setUsers] = useState<Member[]>([])
  const [branches, setBranches] = useState<api.OverviewBranch[]>([])
  const [entries, setEntries] = useState<api.ReportEntry[]>([])
  const [capacity, setCapacity] = useState(5)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    Promise.all([api.getAllUsers(), api.getOverviewBranches(), api.getPreferences()]).then(([u, b, p]) => {
      setUsers(u); setBranches(b)
      const s = DAY_IDX[p.week_start] ?? 1, e = DAY_IDX[p.week_end] ?? 5
      setCapacity(((e - s + 7) % 7) + 1)
    }).catch(() => undefined)
  }, [])

  const weekEnd = useMemo(() => { const x = new Date(week); x.setDate(x.getDate() + 7); return x }, [week])
  useEffect(() => {
    setLoading(true)
    api.getReportEntries(week, weekEnd).then(setEntries).catch(() => setEntries([])).finally(() => setLoading(false))
  }, [week, weekEnd])

  const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  const lastDay = new Date(weekEnd); lastDay.setDate(lastDay.getDate() - 1)

  const rows = users.map(u => {
    const doneJ = entries.filter(e => e.user_id === u.id).reduce((s, e) => s + e.duration_seconds, 0) / 3600 / HOURS_PER_DAY
    const mine = branches.filter(b => b.status !== 'completed' && b.assignees.some(a => a.id === u.id))
    const share = (b: api.OverviewBranch) => Math.max(0, b.allocated_hours - b.logged_seconds / 3600) / HOURS_PER_DAY / Math.max(1, b.assignees.length)
    const dueThisWeek = mine.filter(b => b.due_date && b.due_date <= iso(lastDay))
    const plannedJ = dueThisWeek.reduce((s, b) => s + share(b), 0)
    const backlogJ = mine.reduce((s, b) => s + share(b), 0)
    return { u, doneJ, plannedJ, backlogJ, tasks: mine.length, due: dueThisWeek }
  }).sort((a, b) => b.plannedJ - a.plannedJ)

  const fmt = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short' })
  return (
    <div className="stack16">
      <div className="row gap8 align-center">
        <button className="icon-btn" onClick={() => setWeek(w => { const x = new Date(w); x.setDate(x.getDate() - 7); return x })}>‹</button>
        <strong className="month-label">Semaine du {fmt.format(week)} au {fmt.format(lastDay)}</strong>
        <button className="icon-btn" onClick={() => setWeek(w => { const x = new Date(w); x.setDate(x.getDate() + 7); return x })}>›</button>
        <button className="btn btn-bordered btn-small" onClick={() => setWeek(startOfWeek(new Date()))}>Cette semaine</button>
        <div className="spacer" />
        <span className="muted tiny-11">Disponibilité : {capacity} j / semaine</span>
      </div>
      {loading ? <Spinner /> : (
        <Card>
          <div className="stack16">
            {rows.map(r => {
              const over = r.plannedJ > capacity
              const pct = Math.round((r.plannedJ / capacity) * 100)
              return (
                <div key={r.u.id} className="stack6">
                  <div className="row gap10 align-center">
                    <Avatar id={r.u.id} name={displayName(r.u)} size={28} hex={r.u.color} />
                    <div className="stack2 grow min0">
                      <span className="strong small">{displayName(r.u)}</span>
                      <span className="muted tiny-11">{r.tasks} projet{r.tasks > 1 ? 's' : ''} actif{r.tasks > 1 ? 's' : ''} · reste à faire au total {d1(r.backlogJ)} j</span>
                    </div>
                    <div className="stack2 align-end">
                      <span className={`mono strong small ${over ? 'text-red' : ''}`}>{d1(r.plannedJ)} / {capacity} j prévus</span>
                      <span className="muted tiny-11">{d1(r.doneJ)} j saisis cette semaine</span>
                    </div>
                  </div>
                  <BudgetBar pct={Math.min(100, pct)} height={6} />
                  {over && <span className="text-red tiny-11">⚠ Surcharge : {d1(r.plannedJ - capacity)} j de trop pour les échéances de la semaine</span>}
                  {r.due.length > 0 && (
                    <div className="row gap6 wrap">
                      {r.due.map(b => <span key={b.id} className={`due-chip${b.due_date! < iso(new Date()) ? ' late' : ''}`}>⚑ {b.name} · {b.project_name}</span>)}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </Card>
      )}
      <span className="muted tiny-11">« Prévu » = temps restant des projets assignés dont l'échéance tombe cette semaine (ou est dépassée), réparti entre les personnes assignées.</span>
    </div>
  )
}

// ── Facturation ───────────────────────────────────────────────────────────────

function Billing() {
  const [month, setMonth] = useState(() => addMonths(monthStart(new Date()), -1))
  const [projectId, setProjectId] = useState('all')
  const [entries, setEntries] = useState<api.ReportEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [msg, setMsg] = useState<string | null>(null)

  useEffect(() => {
    setLoading(true)
    api.getReportEntries(month, addMonths(month, 1)).then(setEntries).catch(() => setEntries([])).finally(() => setLoading(false))
  }, [month])

  const projects = useMemo(() => [...new Map(entries.map(e => [e.project_id, e.project_name])).entries()].sort((a, b) => a[1].localeCompare(b[1])), [entries])
  const list = entries.filter(e => projectId === 'all' || e.project_id === projectId)
  const groups = useMemo(() => {
    const m = new Map<string, { name: string; tjm: number | null; s: number }>()
    for (const e of list) {
      const g = m.get(e.project_id) ?? { name: e.project_name, tjm: e.project_tjm, s: 0 }
      g.s += e.duration_seconds
      m.set(e.project_id, g)
    }
    return [...m.entries()].map(([pid, g]) => {
      const j = g.s / 3600 / HOURS_PER_DAY
      return { pid, name: g.name, h: g.s / 3600, j, amount: g.tjm != null ? j * g.tjm : null }
    })
  }, [list])

  const base = `Shebapp-facturation-${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, '0')}`
  async function exportCsv() {
    setMsg(null)
    try {
      const p = await saveFile(`${base}.csv`, 'csv', new TextEncoder().encode(billingCsv(list)))
      if (p) setMsg(`CSV enregistré : ${p}`)
    } catch (e) { setMsg(`Erreur : ${e instanceof Error ? e.message : e}`) }
  }
  async function exportPdf() {
    setMsg(null)
    try {
      const doc = billingPdf(list, month)
      const p = await saveFile(`${base}.pdf`, 'pdf', new Uint8Array(doc.output('arraybuffer')))
      if (p) setMsg(`PDF enregistré : ${p}`)
    } catch (e) { setMsg(`Erreur : ${e instanceof Error ? e.message : e}`) }
  }

  return (
    <div className="stack16">
      <div className="row gap12 align-center wrap">
        <MonthNav month={month} setMonth={setMonth} />
        <select className="input" style={{ width: 220 }} value={projectId} onChange={e => setProjectId(e.target.value)}>
          <option value="all">Tous les clients</option>
          {projects.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select>
        <div className="spacer" />
        <button className="btn btn-bordered" disabled={!list.length} onClick={exportCsv}>⤓ CSV</button>
        <button className="btn btn-accent" disabled={!list.length} onClick={exportPdf}>⤓ PDF</button>
      </div>
      {msg && <p className="small text-green">{msg}</p>}
      {loading ? <Spinner /> : (
        <Card>
          <div className="table-wrap">
            <table className="report-table">
              <thead><tr><th>Client</th><th>Heures</th><th>Jours</th><th>Montant HT (TJM)</th></tr></thead>
              <tbody>
                {groups.length === 0 && <tr><td colSpan={4} className="muted">Aucune session ce mois-ci.</td></tr>}
                {groups.map(g => (
                  <tr key={g.pid}><td className="strong">{g.name}</td><td>{d1(g.h)} h</td><td>{d1(g.j)} j</td><td>{g.amount != null ? eur(g.amount) : '— (TJM non renseigné)'}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
          <span className="muted tiny-11">{list.length} session{list.length > 1 ? 's' : ''} · le détail (date, projet, personne, note) est dans l'export. TJM : ✎ Fiche client sur la page du client.</span>
        </Card>
      )}
    </div>
  )
}
