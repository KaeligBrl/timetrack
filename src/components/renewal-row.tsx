'use client'
import { useState } from 'react'
import { scheduleReviewAction, setRenewalAction } from '@/app/(app)/clients/[id]/actions'
import { PERIODS, currentReview, extendDate, longDate, remaining, reviewDate } from '@/lib/renewal'

/** Accompagnement au mois, au trimestre, à l'année : date de fin, prolongation et rendez-vous de bilan. */
export function RenewalRow({ branchId, projectSlug, months, due, reviews }: { branchId: string; projectSlug: string; months: number | null; due: string | null; reviews: string[] }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [review, setReview] = useState<string | null>(null)
  const period = PERIODS.find((p) => p.months === months)
  const left = due ? remaining(due) : null
  const planned = currentReview(reviews, due)
  async function run(fn: () => Promise<{ error?: string }>) {
    setBusy(true)
    const r = await fn().catch(() => ({ error: 'Connexion impossible, réessaie.' }))
    setError(r.error ?? null); setBusy(false)
    return !r.error
  }
  const save = (m: number | null, d: string | null) => run(() => setRenewalAction(branchId, projectSlug, m, d))
  const schedule = async (d: string) => { if (await run(() => scheduleReviewAction(branchId, projectSlug, d))) setReview(null) }
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs">
      <span className="text-muted-foreground">Accompagnement</span>
      <select aria-label="Accompagnement" className="h-7 rounded-md border bg-background px-2 text-xs disabled:opacity-50" value={months ?? ''} disabled={busy} onChange={(e) => { const m = Number(e.target.value) || null; save(m, m && !due ? extendDate(null, m) : due) }}>
        <option value="">Non</option>
        {PERIODS.map((p) => <option key={p.months} value={p.months}>{p.label}</option>)}
      </select>
      {period && (<>
        <span className="text-muted-foreground">jusqu’au</span>
        {/* Enregistré en quittant le champ : une date tapée au clavier passe par des valeurs incomplètes */}
        <input key={due ?? ''} type="date" aria-label="Fin de l’accompagnement" className="h-7 rounded-md border bg-background px-2 text-xs disabled:opacity-50" defaultValue={due ?? ''} disabled={busy} onBlur={(e) => { if (!e.target.validity.badInput && e.target.value !== (due ?? '')) save(months, e.target.value || null) }} />
        {left && <span className={left.days < 0 ? 'font-medium text-destructive' : left.days <= 30 ? 'font-medium text-amber-600 dark:text-amber-400' : 'text-muted-foreground'}>{left.days < 0 ? 'terminé ' : ''}{left.label}</span>}
        {due && <button type="button" className="h-7 rounded-md border px-2 text-xs font-medium hover:bg-muted disabled:opacity-50" disabled={busy} onClick={() => save(months, extendDate(due, period.months))}>Prolonger {period.extend}</button>}
        {planned ? <span className="text-muted-foreground">📅 Bilan le {longDate(planned)}</span>
          : due && review === null ? <button type="button" className="h-7 rounded-md border px-2 text-xs font-medium hover:bg-muted disabled:opacity-50" disabled={busy} onClick={() => setReview(reviewDate(due, period.months))}>📅 Programmer le bilan</button>
          : review !== null && (<>
            <span className="text-muted-foreground">📅 Bilan le</span>
            <input type="date" aria-label="Date du bilan" className="h-7 rounded-md border bg-background px-2 text-xs disabled:opacity-50" value={review} disabled={busy} onChange={(e) => setReview(e.target.value)} />
            <button type="button" className="h-7 rounded-md border px-2 text-xs font-medium hover:bg-muted disabled:opacity-50" disabled={busy || !review} onClick={() => schedule(review)}>Créer le rendez-vous</button>
            <button type="button" className="h-7 rounded-md border px-2 text-xs font-medium hover:bg-muted disabled:opacity-50" disabled={busy} onClick={() => setReview(null)}>Annuler</button>
          </>)}
      </>)}
      {error && <span role="alert" className="text-destructive">{error}</span>}
    </div>
  )
}
