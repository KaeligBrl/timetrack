'use client'

import { useState, useTransition, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { createProjectAction } from '@/app/(app)/dashboard/actions'

export function CreateProjectDialog() {
  const [open, setOpen] = useState(false)
  const [error, setError] = useState('')
  const [isPending, startTransition] = useTransition()

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    const formData = new FormData(event.currentTarget)

    startTransition(async () => {
      try {
        await createProjectAction(formData)
        setOpen(false)
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Impossible de créer le projet.')
      }
    })
  }

  return (
    <>
      <Button type="button" onClick={() => setOpen(true)}>
        + Nouveau projet
      </Button>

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
                <h2 id="create-project-title" className="text-lg font-semibold">Nouveau projet</h2>
                <p className="mt-1 text-sm text-muted-foreground">Donnez un nom à votre projet pour commencer.</p>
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
                <label htmlFor="project-name" className="text-sm font-medium">Nom du projet</label>
                <Input
                  id="project-name"
                  name="name"
                  placeholder="Ex. Planet Motorsport"
                  required
                  maxLength={80}
                  autoFocus
                />
              </div>

              {error && <p role="alert" className="text-sm text-destructive">{error}</p>}

              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" disabled={isPending} onClick={() => setOpen(false)}>
                  Annuler
                </Button>
                <Button type="submit" disabled={isPending}>
                  {isPending ? 'Création…' : 'Créer le projet'}
                </Button>
              </div>
            </form>
          </section>
        </div>
      )}
    </>
  )
}
