'use client'

import { Button } from '@/components/ui/button'
import { completeProjectAction } from '@/app/(app)/projects/[id]/actions'
import { formatSeconds } from '@/lib/utils'

interface CompleteProjectButtonProps {
  projectId: string
  projectSlug: string
  allocatedSeconds: number
  loggedSeconds: number
}

export function CompleteProjectButton({
  projectId,
  projectSlug,
  allocatedSeconds,
  loggedSeconds,
}: CompleteProjectButtonProps) {
  const delta = allocatedSeconds - loggedSeconds
  const deltaLabel =
    delta >= 0
      ? `${formatSeconds(delta)} gagnés`
      : `${formatSeconds(Math.abs(delta))} dépassés`

  return (
    <form action={completeProjectAction}>
      <input type="hidden" name="project_id" value={projectId} />
      <input type="hidden" name="project_slug" value={projectSlug} />
      <Button
        type="submit"
        variant="outline"
        size="sm"
        className="border-green-600 text-green-700 hover:bg-green-50 dark:border-green-500 dark:text-green-400 dark:hover:bg-green-950"
        onClick={(e) => {
          const msg =
            `Terminer le projet ?\n\n` +
            `Temps alloué : ${formatSeconds(allocatedSeconds)}\n` +
            `Temps réel : ${formatSeconds(loggedSeconds)}\n` +
            `Delta : ${deltaLabel}\n\n` +
            `Le projet passera en statut "Terminé".`
          if (!confirm(msg)) e.preventDefault()
        }}
      >
        Terminer le projet
      </Button>
    </form>
  )
}
