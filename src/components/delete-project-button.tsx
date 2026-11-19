'use client'

import { Button } from '@/components/ui/button'
import { deleteProjectAction } from '@/app/(app)/projects/[id]/actions'

export function DeleteProjectButton({ projectId }: { projectId: string }) {
  return (
    <form action={deleteProjectAction}>
      <input type="hidden" name="project_id" value={projectId} />
      <Button
        type="submit"
        variant="destructive"
        size="sm"
        onClick={(e) => {
          if (!confirm('Supprimer ce projet ?\nToutes les tâches et entrées de temps seront supprimées. Cette action est irréversible.')) {
            e.preventDefault()
          }
        }}
      >
        Supprimer le projet
      </Button>
    </form>
  )
}
