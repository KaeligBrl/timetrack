'use client'

import { useState, useTransition, useRef } from 'react'
import { Button } from '@/components/ui/button'
import { startTimerAction, getUserBranchesAction } from '@/app/(app)/timer/actions'
import type { Project, Branch } from '@/types/database'

interface StartTimerModalProps {
  projects: Project[]
}

/**
 * Modal dialog for starting a timer.
 *
 * - On project select, loads user's assigned branches via server action.
 * - If 0 branches: shows an informational message and disables the button.
 * - If 1 branch: auto-selects it.
 * - If multiple: shows a branch selector.
 * - "Démarrer" calls startTimerAction and closes the modal on success.
 */
export function StartTimerModal({ projects }: StartTimerModalProps) {
  const [open, setOpen] = useState(false)
  const [selectedProjectId, setSelectedProjectId] = useState('')
  const [branches, setBranches] = useState<Branch[]>([])
  const [selectedBranchId, setSelectedBranchId] = useState('')
  const [loadingBranches, setLoadingBranches] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()
  const dialogRef = useRef<HTMLDialogElement>(null)

  function openModal() {
    setOpen(true)
    setSelectedProjectId('')
    setBranches([])
    setSelectedBranchId('')
    setError(null)
    dialogRef.current?.showModal()
  }

  function closeModal() {
    setOpen(false)
    dialogRef.current?.close()
  }

  async function handleProjectChange(projectId: string) {
    setSelectedProjectId(projectId)
    setSelectedBranchId('')
    setBranches([])
    setError(null)

    if (!projectId) return

    setLoadingBranches(true)
    try {
      const result = await getUserBranchesAction(projectId)
      setBranches(result)
      if (result.length === 1) {
        setSelectedBranchId(result[0].id)
      }
    } catch {
      setError('Impossible de charger les branches.')
    } finally {
      setLoadingBranches(false)
    }
  }

  function handleSubmit() {
    if (!selectedBranchId) return
    setError(null)

    startTransition(async () => {
      const result = await startTimerAction(selectedBranchId)
      if ('error' in result) {
        if (result.error === 'not_assigned') {
          setError('Vous n\'êtes pas assigné à cette branche.')
        } else {
          setError(`Erreur : ${result.error}`)
        }
      } else {
        closeModal()
      }
    })
  }

  const noBranches = !loadingBranches && selectedProjectId && branches.length === 0
  const canSubmit = !!selectedBranchId && !isPending && !loadingBranches

  return (
    <>
      <Button
        onClick={openModal}
        className="w-full justify-start"
        variant="outline"
        size="sm"
      >
        Lancer le timer
      </Button>

      {/* Native <dialog> for accessible modal behaviour */}
      <dialog
        ref={dialogRef}
        className="rounded-lg bg-card text-foreground shadow-lg backdrop:bg-black/50 p-6 w-full max-w-sm"
        onClose={closeModal}
      >
        <h2 className="text-base font-semibold mb-4">Lancer le timer</h2>

        {/* Project selector */}
        <div className="mb-4">
          <label htmlFor="tt-project" className="block text-sm font-medium mb-1">
            Projet
          </label>
          <select
            id="tt-project"
            value={selectedProjectId}
            onChange={(e) => handleProjectChange(e.target.value)}
            className="w-full rounded-md border bg-background px-3 py-2 text-sm"
          >
            <option value="">Sélectionner un projet…</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>

        {/* Branch selector / messages */}
        {loadingBranches && (
          <p className="text-sm text-muted-foreground mb-4">Chargement des branches…</p>
        )}

        {noBranches && (
          <p className="text-sm text-muted-foreground mb-4">
            Vous n&apos;êtes assigné à aucune branche sur ce projet.
          </p>
        )}

        {!loadingBranches && branches.length > 1 && (
          <div className="mb-4">
            <label htmlFor="tt-branch" className="block text-sm font-medium mb-1">
              Branche
            </label>
            <select
              id="tt-branch"
              value={selectedBranchId}
              onChange={(e) => setSelectedBranchId(e.target.value)}
              className="w-full rounded-md border bg-background px-3 py-2 text-sm"
            >
              <option value="">Sélectionner une branche…</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>
        )}

        {error && (
          <p className="text-sm text-destructive mb-4">{error}</p>
        )}

        {/* Actions */}
        <div className="flex justify-end gap-2 mt-2">
          <Button variant="ghost" size="sm" onClick={closeModal} disabled={isPending}>
            Annuler
          </Button>
          <Button
            size="sm"
            onClick={handleSubmit}
            disabled={!canSubmit}
          >
            {isPending ? 'Démarrage…' : 'Démarrer'}
          </Button>
        </div>
      </dialog>
    </>
  )
}
