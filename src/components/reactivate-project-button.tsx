'use client'

import { Button } from '@/components/ui/button'
import { reactivateProjectAction } from '@/app/(app)/projects/[id]/actions'

interface ReactivateProjectButtonProps {
  projectId: string
  projectSlug: string
}

export function ReactivateProjectButton({ projectId, projectSlug }: ReactivateProjectButtonProps) {
  return (
    <form action={reactivateProjectAction}>
      <input type="hidden" name="project_id" value={projectId} />
      <input type="hidden" name="project_slug" value={projectSlug} />
      <Button
        type="submit"
        variant="outline"
        size="sm"
        className="border-blue-600 text-blue-700 hover:bg-blue-50 dark:border-blue-500 dark:text-blue-400 dark:hover:bg-blue-950"
        onClick={(e) => {
          if (!confirm('Remettre ce projet en cours ? Le statut "Terminé" et la date de complétion seront effacés.')) {
            e.preventDefault()
          }
        }}
      >
        Remettre en cours
      </Button>
    </form>
  )
}
