'use client'

import { useEffect, useRef, useState, useTransition, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { ColorPalette } from '@/components/color-palette'
import type { ProjectMemberOption } from '@/lib/project-members'
import { createProjectAction } from '@/app/(app)/dashboard/actions'

type Props = {
  availableUsers: ProjectMemberOption[]
}

function displayName(member: ProjectMemberOption) {
  return [member.first_name].filter(Boolean).join(' ')
    || member.full_name
    || member.email
    || 'Utilisateur sans nom'
}

export function FirstProjectDialog({ availableUsers }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const [error, setError] = useState('')
  const [isPending, startTransition] = useTransition()

  useEffect(() => {
    dialogRef.current?.showModal()
  }, [])

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    const formData = new FormData(event.currentTarget)
    startTransition(async () => {
      try {
        const r = await createProjectAction(formData)
        if (r?.error) { setError(r.error); return }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Impossible de créer le client.')
      }
    })
  }

  return (
    <dialog
      ref={dialogRef}
      className="rounded-xl shadow-2xl p-0 w-full max-w-md backdrop:bg-black/50"
      style={{ border: 'none' }}
    >
      <div className="p-6 space-y-4">
        <div className="text-center space-y-2 pb-2">
          <div className="text-4xl">🚀</div>
          <h2 className="text-lg font-semibold">Bienvenue sur Sheb’app !</h2>
          <p className="text-sm text-muted-foreground">
            Créez votre premier client pour commencer à suivre votre temps.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <label htmlFor="fp-name" className="text-sm font-medium">Nom du client</label>
            <Input
              id="fp-name"
              name="name"
              placeholder="Ex. Planet Motorsport"
              required
              maxLength={80}
              autoFocus
            />
          </div>

          <div className="space-y-2">
            <label htmlFor="fp-member" className="text-sm font-medium">Membre à ajouter</label>
            <select
              id="fp-member"
              name="member_id"
              defaultValue=""
              disabled={availableUsers.length === 0}
              className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm disabled:cursor-not-allowed disabled:opacity-60"
            >
              <option value="">
                {availableUsers.length > 0 ? 'Aucun membre supplémentaire' : 'Aucun autre utilisateur inscrit'}
              </option>
              {availableUsers.map((member) => (
                <option key={member.id} value={member.id}>
                  {displayName(member)}{member.email ? ` · ${member.email}` : ''}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-2">
            <label htmlFor="fp-budget" className="text-sm font-medium">Budget HT (€) <span className="text-muted-foreground font-normal">(optionnel)</span></label>
            <Input
              id="fp-budget"
              name="budget_ht"
              type="number"
              min="0"
              step="0.01"
              placeholder="Ex. 5000"
            />
          </div>

          <ColorPalette label="Couleur (optionnel)" />

          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}

          <Button type="submit" disabled={isPending} className="w-full">
            {isPending ? 'Création…' : 'Créer mon premier client'}
          </Button>
        </form>
      </div>
    </dialog>
  )
}
