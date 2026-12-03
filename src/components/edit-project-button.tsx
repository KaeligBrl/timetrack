'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { ColorPalette } from '@/components/color-palette'
import { updateProjectAction } from '@/app/(app)/projects/[id]/actions'

interface Props {
  projectId: string
  projectSlug: string
  currentName: string
  currentColor: string | null
}

export function EditProjectButton({ projectId, projectSlug, currentName, currentColor }: Props) {
  const [open, setOpen] = useState(false)

  if (!open) {
    return (
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
        Modifier
      </Button>
    )
  }

  return (
    <form
      action={updateProjectAction}
      className="flex flex-wrap items-end gap-3 rounded-lg border bg-muted/40 p-4"
    >
      <input type="hidden" name="project_id" value={projectId} />
      <input type="hidden" name="slug" value={projectSlug} />
      <div className="flex flex-col gap-1">
        <label className="text-xs text-muted-foreground">Nom du projet</label>
        <Input name="name" defaultValue={currentName} required className="w-56" />
      </div>
      <div className="flex flex-col gap-1">
        <label className="text-xs text-muted-foreground">Couleur</label>
        <ColorPalette label="" defaultValue={currentColor ?? undefined} />
      </div>
      <div className="flex gap-2">
        <Button type="submit">Enregistrer</Button>
        <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Annuler</Button>
      </div>
    </form>
  )
}
