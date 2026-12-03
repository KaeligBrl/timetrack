'use client'

import { useState, useTransition } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { updateProjectBudgetAction } from '@/app/(app)/projects/[id]/actions'

function formatEur(n: number) {
  return new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(n)
}

interface Props {
  projectId: string
  projectSlug: string
  budgetHt: number | null
  canEdit: boolean
  allocatedSeconds?: number
  loggedSeconds?: number
  tauxHorairePerso?: number | null
}

export function ProjectBudgetCard({
  projectId,
  projectSlug,
  budgetHt,
  canEdit,
  allocatedSeconds = 0,
  loggedSeconds = 0,
  tauxHorairePerso,
}: Props) {
  const [editing, setEditing] = useState(false)
  const [value, setValue] = useState(budgetHt?.toString() ?? '')
  const [isPending, startTransition] = useTransition()

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const formData = new FormData()
    formData.set('project_id', projectId)
    formData.set('project_slug', projectSlug)
    formData.set('budget_ht', value)
    startTransition(async () => {
      await updateProjectBudgetAction(formData)
      setEditing(false)
    })
  }

  const ht = budgetHt ?? 0
  const ttc = ht * 1.2

  const allocatedH = allocatedSeconds / 3600
  const loggedH = loggedSeconds / 3600

  // Taux cible : paramétré en priorité, sinon implicite (budget / alloué)
  const tauxCible = tauxHorairePerso ?? (allocatedH > 0 && ht > 0 ? ht / allocatedH : 0)

  // Taux effectif actuel = budget / heures réelles (ce qu'on gagne vraiment à l'instant T)
  const tauxEffectif = ht > 0 && loggedH > 0 ? ht / loggedH : null

  // Rentabilité via taux cible
  const hasRenta = tauxCible > 0 && loggedH > 0
  const coutReel = tauxCible * loggedH
  const marge = ht - coutReel
  const pct = hasRenta && ht > 0 ? Math.min((coutReel / ht) * 100, 150) : 0
  const rentaPct = hasRenta && ht > 0 ? Math.round((marge / ht) * 100) : 0
  const isOver = ht > 0 && coutReel > ht

  // Comparaison taux effectif vs cible
  const tauxEffectifBetter = tauxEffectif !== null && tauxCible > 0 && tauxEffectif > tauxCible

  return (
    <div className="rounded-lg border bg-card p-4 space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">Budget devis</p>
        {canEdit && !editing && (
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="text-xs text-muted-foreground hover:text-foreground"
          >
            {budgetHt ? 'Modifier' : '+ Ajouter'}
          </button>
        )}
      </div>

      {editing ? (
        <form onSubmit={handleSubmit} className="flex items-center gap-2">
          <Input
            type="number"
            min="0"
            step="0.01"
            placeholder="Budget HT (€)"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            className="h-8 text-sm"
            autoFocus
          />
          <Button type="submit" size="sm" disabled={isPending}>OK</Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => setEditing(false)}>✕</Button>
        </form>
      ) : budgetHt ? (
        <div className="space-y-4">
          {/* Montants HT / TTC */}
          <div className="flex gap-6">
            <div>
              <p className="text-xs text-muted-foreground">HT</p>
              <p className="text-xl font-bold">{formatEur(ht)}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">TTC (20%)</p>
              <p className="text-xl font-bold text-muted-foreground">{formatEur(ttc)}</p>
            </div>
            {tauxCible > 0 && (
              <div>
                <p className="text-xs text-muted-foreground">Taux cible</p>
                <p className="text-xl font-bold">{formatEur(tauxCible)}/h</p>
              </div>
            )}
            {tauxEffectif !== null && (
              <div>
                <p className="text-xs text-muted-foreground">Taux effectif</p>
                <p className={`text-xl font-bold ${tauxEffectifBetter ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400'}`}>
                  {formatEur(tauxEffectif)}/h
                </p>
                <p className="text-[10px] text-muted-foreground">
                  {tauxEffectifBetter ? '▲' : '▼'} {formatEur(Math.abs(tauxEffectif - tauxCible))}/h vs cible
                </p>
              </div>
            )}
          </div>

          {/* Barre de rentabilité */}
          {hasRenta && loggedSeconds > 0 && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-muted-foreground">Rentabilité</span>
                <span className={isOver ? 'text-red-600 dark:text-red-400 font-semibold' : 'text-green-600 dark:text-green-400 font-semibold'}>
                  {isOver ? '−' : '+'}{formatEur(Math.abs(marge))}
                  <span className="ml-1 font-normal text-muted-foreground">
                    ({isOver ? '−' : '+'}{Math.abs(rentaPct)}%)
                  </span>
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className={`h-full rounded-full transition-all ${isOver ? 'bg-red-500' : 'bg-green-500'}`}
                  style={{ width: `${Math.min(pct, 100)}%` }}
                />
              </div>
              <div className="flex justify-between text-[10px] text-muted-foreground">
                <span>Coût réel : {formatEur(coutReel)}</span>
                <span>Budget : {formatEur(ht)}</span>
              </div>
            </div>
          )}

          {/* Légende */}
          <div className="border-t pt-3 grid grid-cols-1 gap-1.5 sm:grid-cols-3">
            <div className="flex gap-2 text-[11px] text-muted-foreground">
              <span className="font-medium text-foreground">HT / TTC</span>
              <span>Montant signé avec le client. TTC = HT × 1,20 (TVA 20%).</span>
            </div>
            <div className="flex gap-2 text-[11px] text-muted-foreground">
              <span className="font-medium text-foreground">Taux cible</span>
              <span>Votre objectif horaire (paramètres). Sert à calculer le coût réel.</span>
            </div>
            <div className="flex gap-2 text-[11px] text-muted-foreground">
              <span className={`font-medium ${tauxEffectif !== null ? (tauxEffectifBetter ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400') : 'text-foreground'}`}>Taux effectif</span>
              <span>Budget ÷ heures réelles. {tauxEffectif !== null ? (tauxEffectifBetter ? 'Vous êtes au-dessus de votre objectif ✓' : 'Vous êtes en dessous de votre objectif.') : 'Calculé dès que du temps est enregistré.'}</span>
            </div>
          </div>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">
          {canEdit ? 'Aucun budget défini' : 'Ajoutez un budget sur chaque tâche pour voir le total ici.'}
        </p>
      )}
    </div>
  )
}
