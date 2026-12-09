'use client'
import { HOURS_PER_DAY } from '@/lib/days'

import { useState, useTransition } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { updateProjectBudgetAction } from '@/app/(app)/clients/[id]/actions'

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
  const tauxCible = tauxHorairePerso ?? (allocatedH > 0 && ht > 0 ? ht / allocatedH : 0)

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
              <p className="text-xl font-bold">{formatEur(tauxCible)}/h · {formatEur(tauxCible * HOURS_PER_DAY)}/j</p>
            </div>
          )}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">
          {canEdit ? 'Aucun budget défini' : 'Ajoutez un budget sur chaque projet pour voir le total ici.'}
        </p>
      )}
    </div>
  )
}
