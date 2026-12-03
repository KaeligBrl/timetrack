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

  // Rentabilité : taux perso en priorité, sinon implicite (budget / heures allouées)
  const allocatedH = allocatedSeconds / 3600
  const loggedH = loggedSeconds / 3600
  const tauxHoraire = tauxHorairePerso ?? (allocatedH > 0 && ht > 0 ? ht / allocatedH : 0)
  const hasRenta = tauxHoraire > 0 && loggedH > 0
  const coutReel = tauxHoraire * loggedH
  const marge = ht - coutReel
  const pct = hasRenta && ht > 0 ? Math.min((coutReel / ht) * 100, 150) : 0
  const rentaPct = hasRenta && ht > 0 ? Math.round((marge / ht) * 100) : 0
  const isOver = ht > 0 && coutReel > ht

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
            {hasRenta && (
              <div>
                <p className="text-xs text-muted-foreground">Taux horaire</p>
                <p className="text-xl font-bold">{formatEur(tauxHoraire)}/h</p>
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
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">Aucun budget défini</p>
      )}
    </div>
  )
}
