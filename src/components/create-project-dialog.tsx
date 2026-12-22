'use client'

import { useState, useTransition, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { ColorPalette } from '@/components/color-palette'
import type { ProjectMemberOption } from '@/lib/project-members'
import { createProjectAction } from '@/app/(app)/dashboard/actions'

type Props = {
  availableUsers: ProjectMemberOption[]
  /** Affiche un simple « + » (barre latérale) au lieu du bouton complet. */
  compact?: boolean
}

function displayName(member: ProjectMemberOption) {
  return [member.first_name].filter(Boolean).join(' ')
    || member.full_name
    || member.email
    || 'Utilisateur sans nom'
}

export function CreateProjectDialog({ availableUsers, compact = false }: Props) {
  const [open, setOpen] = useState(false)
  const [error, setError] = useState('')
  const [isPending, startTransition] = useTransition()

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    const formData = new FormData(event.currentTarget)

    startTransition(async () => {
      try {
        const r = await createProjectAction(formData)
        if (r?.error) { setError(r.error); return }
        setOpen(false)
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Impossible de créer le client.')
      }
    })
  }

  return (
    <>
      {compact ? (
        <button
          type="button"
          title="Nouveau client"
          aria-label="Nouveau client"
          onClick={() => setOpen(true)}
          className="flex h-6 w-6 items-center justify-center rounded-md text-base text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
        >
          +
        </button>
      ) : (
        <Button type="button" onClick={() => setOpen(true)}>
          + Nouveau client
        </Button>
      )}

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !isPending) setOpen(false)
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-project-title"
            className="w-full max-w-md rounded-lg border bg-background p-6 shadow-lg"
          >
            <div className="mb-5 flex items-start justify-between gap-4">
              <div>
                <h2 id="create-project-title" className="text-lg font-semibold">Nouveau client</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Donnez un nom au client et choisissez le membre à ajouter.
                </p>
              </div>
              <button
                type="button"
                aria-label="Fermer"
                disabled={isPending}
                onClick={() => setOpen(false)}
                className="rounded-md px-2 py-1 text-muted-foreground hover:bg-muted disabled:opacity-50"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <label htmlFor="project-name" className="text-sm font-medium">Nom du client</label>
                <Input
                  id="project-name"
                  name="name"
                  placeholder="Ex. Planet Motorsport"
                  required
                  maxLength={80}
                  autoFocus
                />
              </div>

              <div className="space-y-2">
                <label htmlFor="project-member" className="text-sm font-medium">
                  Membre à ajouter
                </label>
                <select
                  id="project-member"
                  name="member_id"
                  defaultValue=""
                  disabled={availableUsers.length === 0}
                  className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <option value="">
                    {availableUsers.length > 0
                      ? 'Aucun membre supplémentaire'
                      : 'Aucun autre utilisateur inscrit'}
                  </option>
                  {availableUsers.map((member) => (
                    <option key={member.id} value={member.id}>
                      {displayName(member)}{member.email ? ` · ${member.email}` : ''}
                    </option>
                  ))}
                </select>
                <p className="text-xs text-muted-foreground">
                  Tu seras automatiquement ajouté comme créateur du client.
                </p>
              </div>

              <div className="space-y-2">
                <label htmlFor="project-budget" className="text-sm font-medium">Budget HT (€) <span className="text-muted-foreground font-normal">(optionnel)</span></label>
                <Input
                  id="project-budget"
                  name="budget_ht"
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="Ex. 5000"
                />
              </div>

              <ColorPalette label="Couleur (optionnel)" />

              {error && <p role="alert" className="text-sm text-destructive">{error}</p>}

              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" disabled={isPending} onClick={() => setOpen(false)}>
                  Annuler
                </Button>
                <Button type="submit" disabled={isPending}>
                  {isPending ? 'Création…' : 'Créer le client'}
                </Button>
              </div>
            </form>
          </section>
        </div>
      )}
    </>
  )
}
