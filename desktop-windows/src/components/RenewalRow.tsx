import { useState } from 'react'
import * as api from '../lib/api'
import { PERIODS, currentReview, extendDate, longDate, remaining, reviewDate } from '../lib/renewal'

/** Accompagnement au mois, au trimestre, à l'année : date de fin, prolongation et rendez-vous de bilan. */
export default function RenewalRow({ branchId, months, due, reviews, onChanged }: { branchId: string; months: number | null; due: string | null; reviews: string[]; onChanged: () => Promise<void> }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [review, setReview] = useState<string | null>(null)
  const period = PERIODS.find((p) => p.months === months)
  const left = due ? remaining(due) : null
  const planned = currentReview(reviews, due)
  async function run(fn: () => Promise<unknown>) {
    setBusy(true); setError(null)
    try { await fn(); await onChanged(); return true } catch (e) { setError(e instanceof Error ? e.message : String(e)); return false } finally { setBusy(false) }
  }
  const save = (m: number | null, d: string | null) => run(() => api.setBranchRenewal(branchId, m, d))
  const schedule = async (d: string) => { if (await run(() => api.scheduleReview(branchId, d))) setReview(null) }
  return (
    <div className="row gap8 align-center" style={{ flexWrap: 'wrap' }}>
      <span className="muted small">Accompagnement</span>
      <select aria-label="Accompagnement" className="input" style={{ width: 'auto' }} value={months ?? ''} disabled={busy} onChange={(e) => { const m = Number(e.target.value) || null; save(m, m && !due ? extendDate(null, m) : due) }}>
        <option value="">Non</option>
        {PERIODS.map((p) => <option key={p.months} value={p.months}>{p.label}</option>)}
      </select>
      {period && (<>
        <span className="muted small">jusqu’au</span>
        {/* Enregistré en quittant le champ : une date tapée au clavier passe par des valeurs incomplètes */}
        <input key={due ?? ''} type="date" aria-label="Fin de l’accompagnement" className="input" style={{ width: 'auto' }} defaultValue={due ?? ''} disabled={busy} onBlur={(e) => { if (!e.target.validity.badInput && e.target.value !== (due ?? '')) save(months, e.target.value || null) }} />
        {left && <span className={`small ${left.days < 0 ? 'text-red strong' : left.days <= 30 ? 'strong' : 'muted'}`} style={left.days >= 0 && left.days <= 30 ? { color: '#d97706' } : undefined}>{left.days < 0 ? 'terminé ' : ''}{left.label}</span>}
        {due && <button type="button" className="btn btn-bordered btn-small" disabled={busy} onClick={() => save(months, extendDate(due, period.months))}>Prolonger {period.extend}</button>}
        {planned ? <span className="muted small">📅 Bilan le {longDate(planned)}</span>
          : due && review === null ? <button type="button" className="btn btn-bordered btn-small" disabled={busy} onClick={() => setReview(reviewDate(due, period.months))}>📅 Programmer le bilan</button>
          : review !== null && (<>
            <span className="muted small">📅 Bilan le</span>
            <input type="date" aria-label="Date du bilan" className="input" style={{ width: 'auto' }} value={review} disabled={busy} onChange={(e) => setReview(e.target.value)} />
            <button type="button" className="btn btn-bordered btn-small" disabled={busy || !review} onClick={() => schedule(review)}>Créer le rendez-vous</button>
            <button type="button" className="btn btn-bordered btn-small" disabled={busy} onClick={() => setReview(null)}>Annuler</button>
          </>)}
      </>)}
      {error && <span role="alert" className="error">{error}</span>}
    </div>
  )
}
