'use client'

import { useState, useTransition, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import type { ProjectMemberOption } from '@/lib/project-members'
import { addProjectMemberAction, removeProjectMemberAction } from '@/app/(app)/projects/[id]/actions'

type Props = {
  projectId: string
  projectSlug: string
  creatorId: string
  canManage: boolean
  members: ProjectMemberOption[]
  availableMembers: ProjectMemberOption[]
}

function displayName(member: ProjectMemberOption) {
  return [member.first_name, member.last_name].filter(Boolean).join(' ')
    || member.full_name
    || member.email
    || 'Utilisateur sans nom'
}

export function ProjectMembersManager({
  projectId,
  projectSlug,
  creatorId,
  canManage,
  members,
  availableMembers,
}: Props) {
  const [open, setOpen] = useState(false)
  const [selectedUserId, setSelectedUserId] = useState('')
  const [error, setError] = useState('')
  const [isPending, startTransition] = useTransition()

  function handleAdd(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!selectedUserId) {
      setError('Sélectionnez un utilisateur.')
      return
    }

    setError('')
    const formData = new FormData()
    formData.set('project_id', projectId)
    formData.set('project_slug', projectSlug)
    formData.set('user_id', selectedUserId)

    startTransition(async () => {
      try {
        await addProjectMemberAction(formData)
        setOpen(false)
        setSelectedUserId('')
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Impossible d’ajouter ce membre.')
      }
    })
  }

  function handleRemove(userId: string) {
    const formData = new FormData()
    formData.set('project_id', projectId)
    formData.set('project_slug', projectSlug)
    formData.set('user_id', userId)

    startTransition(async () => {
      try {
        await removeProjectMemberAction(formData)
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Impossible de retirer ce membre.')
      }
    })
  }

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-medium uppercase tracking-wide text-muted-foreground">
            Membres du projet
          </h2>
          <p className="text-xs text-muted-foreground mt-1">
            {members.length} {members.length === 1 ? 'membre' : 'membres'}
          </p>
        </div>
        {canManage && (
          <Button type="button" onClick={() => { setError(''); setOpen(true) }}>
            + Ajouter un membre
          </Button>
        )}
      </div>

      {error && !open && <p role="alert" className="text-sm text-destructive">{error}</p>}

      <div className="rounded-lg border divide-y">
        {members.map((member) => (
          <div key={member.id} className="flex items-center justify-between gap-3 px-4 py-3">
            <div className="min-w-0">
              <p className="text-sm font-medium truncate">{displayName(member)}</p>
              {member.email && <p className="text-xs text-muted-foreground truncate">{member.email}</p>}
            </div>
            {canManage && member.id !== creatorId && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={isPending}
                onClick={() => handleRemove(member.id)}
                className="text-destructive hover:text-destructive"
              >
                Retirer
              </Button>
            )}
          </div>
        ))}
      </div>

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
            aria-labelledby="add-project-member-title"
            className="w-full max-w-md rounded-lg border bg-background p-6 shadow-lg"
          >
            <div className="mb-5 flex items-start justify-between gap-4">
              <div>
                <h2 id="add-project-member-title" className="text-lg font-semibold">Ajouter un membre</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Choisissez un utilisateur déjà inscrit sur TimeTrack.
                </p>
              </div>
              <button
                type="button"
                aria-label="Fermer"
                disabled={isPending}
                onClick={() => setOpen(false)}
                className="rounded-md px-2 py-1 text-muted-foreground hover:bg-muted"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleAdd} className="space-y-4">
              {availableMembers.length > 0 ? (
                <select
                  value={selectedUserId}
                  onChange={(event) => setSelectedUserId(event.target.value)}
                  required
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                >
                  <option value="">Sélectionner un utilisateur…</option>
                  {availableMembers.map((member) => (
                    <option key={member.id} value={member.id}>
                      {displayName(member)}{member.email ? ` · ${member.email}` : ''}
                    </option>
                  ))}
                </select>
              ) : (
                <p className="rounded-md bg-muted p-3 text-sm text-muted-foreground">
                  Aucun autre utilisateur inscrit n’est disponible pour ce projet.
                </p>
              )}

              {error && <p role="alert" className="text-sm text-destructive">{error}</p>}

              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" disabled={isPending} onClick={() => setOpen(false)}>
                  Annuler
                </Button>
                <Button type="submit" disabled={isPending || availableMembers.length === 0}>
                  {isPending ? 'Ajout…' : 'Ajouter'}
                </Button>
              </div>
            </form>
          </section>
        </div>
      )}
    </section>
  )
}
