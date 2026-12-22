'use client'
import { useState, useTransition } from 'react'
import { setNoBudgetAction } from './actions'

type C = { id: string; name: string; no_budget: boolean }

/** Paramètres › Clients : clients sans budget (bénévolat, associations, nous-mêmes). */
export function NoBudgetClients({ clients }: { clients: C[] }) {
  const [list, setList] = useState(clients)
  const [error, setError] = useState<string | null>(null)
  const [pending, start] = useTransition()
  const selected = list.filter((c) => c.no_budget)
  const others = list.filter((c) => !c.no_budget)

  function toggle(id: string, value: boolean) {
    setError(null)
    start(async () => {
      const r = await setNoBudgetAction(id, value)
      if (r?.error) { setError(r.error); return }
      setList((l) => l.map((c) => (c.id === id ? { ...c, no_budget: value } : c)))
    })
  }

  return (
    <div className="space-y-3 rounded-lg border p-4">
      <div>
        <p className="text-sm font-medium">Clients sans budget</p>
        <p className="text-xs text-muted-foreground">Pour le travail offert (associations, bénévolat) ou pour nous-mêmes : pas de budget devis, de temps alloué ni de budget HT.</p>
      </div>
      <select value="" disabled={pending || others.length === 0} onChange={(e) => e.target.value && toggle(e.target.value, true)}
        className="h-9 w-full max-w-sm rounded-md border bg-background px-2 text-sm">
        <option value="">{others.length ? 'Ajouter un client…' : 'Tous les clients sont déjà sans budget'}</option>
        {others.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
      </select>
      {selected.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium">Sans budget :</span>
          {selected.map((c) => (
            <span key={c.id} className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 text-sm font-medium text-primary">
              {c.name}
              <button type="button" disabled={pending} onClick={() => toggle(c.id, false)} aria-label={`Retirer ${c.name}`} className="text-muted-foreground hover:text-foreground">✕</button>
            </span>
          ))}
        </div>
      )}
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  )
}
