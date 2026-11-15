'use client'

import { useState, useTransition, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { createManualTimeEntryAction, getUserBranchesAction } from '@/app/(app)/timer/actions'
import type { Project, Branch } from '@/types/database'

interface ManualTimeEntryFormProps {
  projects: Project[]
}

/** Form for logging a completed time range without starting the timer. */
export function ManualTimeEntryForm({ projects }: ManualTimeEntryFormProps) {
  const [open, setOpen] = useState(false)
  const [projectId, setProjectId] = useState('')
  const [branches, setBranches] = useState<Branch[]>([])
  const [branchId, setBranchId] = useState('')
  const [date, setDate] = useState(() => localDateValue(new Date()))
  const [startTime, setStartTime] = useState('09:00')
  const [endTime, setEndTime] = useState('10:00')
  const [loadingBranches, setLoadingBranches] = useState(false)
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const router = useRouter()

  async function handleProjectChange(value: string) {
    setProjectId(value)
    setBranchId('')
    setBranches([])
    setError(null)
    if (!value) return

    setLoadingBranches(true)
    try {
      const rows = await getUserBranchesAction(value)
      setBranches(rows)
      if (rows.length === 1) setBranchId(rows[0].id)
    } catch {
      setError('Impossible de charger les tâches de ce projet.')
    } finally {
      setLoadingBranches(false)
    }
  }

  function resetForm() {
    setProjectId('')
    setBranches([])
    setBranchId('')
    setDate(localDateValue(new Date()))
    setStartTime('09:00')
    setEndTime('10:00')
    setError(null)
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)

    const start = new Date(date + 'T' + startTime)
    const end = new Date(date + 'T' + endTime)
    if (!branchId) {
      setError('Sélectionnez une tâche.')
      return
    }
    if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime()) || end <= start) {
      setError('L’heure de fin doit être après l’heure de début.')
      return
    }

    startTransition(async () => {
      const result = await createManualTimeEntryAction(
        branchId,
        start.toISOString(),
        end.toISOString(),
      )
      if ('error' in result) {
        if (result.error.includes('time_overlap')) {
          setError('Cette période chevauche une autre activité ou un chronomètre en cours.')
        } else if (result.error.includes('not_assigned')) {
          setError('Vous n’êtes pas assigné à cette tâche.')
        } else {
          setError('Impossible d’enregistrer cette activité. Vérifiez les informations.')
        }
        return
      }

      resetForm()
      setOpen(false)
      router.refresh()
    })
  }

  return (
    <div>
      <Button type="button" variant="outline" onClick={() => setOpen((value) => !value)}>
        {open ? 'Fermer' : '＋ Ajouter manuellement'}
      </Button>

      {open && (
        <form onSubmit={handleSubmit} className="mt-4 rounded-xl border bg-card p-5">
          <div className="mb-4">
            <h3 className="font-semibold">Ajouter une activité</h3>
            <p className="mt-1 text-sm text-muted-foreground">
              Enregistrez une durée déjà effectuée.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="space-y-1 text-sm">
              <span className="font-medium">Projet</span>
              <select
                required
                value={projectId}
                onChange={(event) => handleProjectChange(event.target.value)}
                className="w-full rounded-md border bg-background px-3 py-2"
              >
                <option value="">Choisir un projet…</option>
                {projects.map((project) => (
                  <option key={project.id} value={project.id}>{project.name}</option>
                ))}
              </select>
            </label>

            <label className="space-y-1 text-sm">
              <span className="font-medium">Tâche</span>
              <select
                required
                value={branchId}
                onChange={(event) => setBranchId(event.target.value)}
                disabled={!projectId || loadingBranches || branches.length === 0}
                className="w-full rounded-md border bg-background px-3 py-2 disabled:opacity-50"
              >
                <option value="">
                  {loadingBranches ? 'Chargement…' : 'Choisir une tâche…'}
                </option>
                {branches.map((branch) => (
                  <option key={branch.id} value={branch.id}>{branch.name}</option>
                ))}
              </select>
            </label>

            <label className="space-y-1 text-sm">
              <span className="font-medium">Date</span>
              <input
                type="date"
                required
                value={date}
                onChange={(event) => setDate(event.target.value)}
                className="w-full rounded-md border bg-background px-3 py-2"
              />
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1 text-sm">
                <span className="font-medium">Début</span>
                <input
                  type="time"
                  required
                  value={startTime}
                  onChange={(event) => setStartTime(event.target.value)}
                  className="w-full rounded-md border bg-background px-3 py-2"
                />
              </label>
              <label className="space-y-1 text-sm">
                <span className="font-medium">Fin</span>
                <input
                  type="time"
                  required
                  value={endTime}
                  onChange={(event) => setEndTime(event.target.value)}
                  className="w-full rounded-md border bg-background px-3 py-2"
                />
              </label>
            </div>
          </div>

          {projectId && !loadingBranches && branches.length === 0 && (
            <p className="mt-3 text-sm text-muted-foreground">
              Vous n’êtes assigné à aucune tâche de ce projet.
            </p>
          )}
          {error && <p className="mt-3 text-sm text-destructive">{error}</p>}

          <div className="mt-5 flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => { resetForm(); setOpen(false) }} disabled={pending}>
              Annuler
            </Button>
            <Button type="submit" disabled={pending || loadingBranches || !branchId}>
              {pending ? 'Enregistrement…' : 'Enregistrer le temps'}
            </Button>
          </div>
        </form>
      )}
    </div>
  )
}

function localDateValue(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return year + '-' + month + '-' + day
}
