'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { ColorPalette } from '@/components/color-palette'

interface Profile {
  id: string
  first_name: string | null
  last_name: string | null
  full_name: string | null
  email: string | null
}

interface FirstTaskDialogProps {
  projectId: string
  profiles: Profile[]
  action: (formData: FormData) => Promise<void>
}

export function FirstTaskDialog({ projectId, profiles, action }: FirstTaskDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const router = useRouter()

  useEffect(() => {
    dialogRef.current?.showModal()
  }, [])

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setPending(true)
    setError(null)
    const fd = new FormData(e.currentTarget)
    try {
      await action(fd)
    } catch {
      setError('Impossible de créer le projet.')
      setPending(false)
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className="rounded-xl shadow-2xl p-0 w-full max-w-md backdrop:bg-black/50"
      style={{ border: 'none' }}
    >
      <div className="p-6 space-y-4">
        <div>
          <h2 className="text-lg font-semibold">Configurer le client</h2>
          <p className="text-sm text-muted-foreground mt-1">
            Ce client n&apos;a pas encore de projet. Créez-en un pour continuer.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-3">
          <input type="hidden" name="project_id" value={projectId} />
          <div className="space-y-1">
            <label className="text-xs font-medium text-muted-foreground">Nom du projet</label>
            <Input name="name" placeholder="ex. Développement front-end" required />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-muted-foreground">Temps alloué (facultatif)</label>
            <div className="flex items-center gap-2"><Input name="allocated_days" type="number" min="0" step="0.5" placeholder="0" className="w-20" /><span className="text-sm text-muted-foreground">j</span><Input name="allocated_hours" type="number" min="0" step="0.25" placeholder="0" className="w-20" /><span className="text-sm text-muted-foreground">h</span><select name="allocation_period" defaultValue="total" className="h-9 rounded-md border bg-background px-2 text-sm"><option value="total">au total</option><option value="monthly">par mois</option></select></div>
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-muted-foreground">Assigner à</label>
            <select
              name="assigned_user_id"
              required
              defaultValue=""
              className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm"
            >
              <option value="" disabled>Sélectionner un membre…</option>
              {profiles.map((p) => {
                const name = [p.first_name, p.last_name].filter(Boolean).join(' ') || p.full_name || p.email || 'Utilisateur'
                return <option key={p.id} value={p.id}>{name}</option>
              })}
            </select>
          </div>
          <ColorPalette label="Couleur (optionnel)" />
          {error && <p className="text-xs text-destructive">{error}</p>}
          <div className="flex gap-2">
            <Button type="submit" disabled={pending} className="flex-1">
              {pending ? 'Création…' : 'Créer le projet'}
            </Button>
            <Button type="button" variant="outline" onClick={() => router.push('/dashboard')}>
              Annuler
            </Button>
          </div>
        </form>
      </div>
    </dialog>
  )
}
