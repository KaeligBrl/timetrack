'use client'
import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { createMemberAction } from './actions'

const EMPTY = { first_name: '', last_name: '', email: '', password: '' }

export function AddMemberForm() {
  const [open, setOpen] = useState(false)
  const [f, setF] = useState(EMPTY)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [pending, start] = useTransition()
  const router = useRouter()
  const set = (k: keyof typeof EMPTY) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value })

  if (!open) return <Button type="button" onClick={() => { setOpen(true); setMsg(null) }}>+ Ajouter un compte</Button>
  return (
    <form className="space-y-3 rounded-lg border p-4" onSubmit={(e) => {
      e.preventDefault()
      start(async () => {
        const r = await createMemberAction(f)
        if (r.error) setMsg({ ok: false, text: r.error })
        else { setMsg({ ok: true, text: `Compte créé pour ${f.first_name} ${f.last_name}. Communique-lui son e-mail et son mot de passe.` }); setF(EMPTY); setOpen(false); router.refresh() }
      })
    }}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Input placeholder="Prénom" value={f.first_name} onChange={set('first_name')} required />
        <Input placeholder="Nom" value={f.last_name} onChange={set('last_name')} required />
        <Input type="email" placeholder="Adresse e-mail (sert à se connecter)" value={f.email} onChange={set('email')} required autoComplete="off" />
        <Input type="text" placeholder="Mot de passe (8 caractères min.)" value={f.password} onChange={set('password')} minLength={8} required autoComplete="new-password" />
      </div>
      {msg && <p className={`text-sm ${msg.ok ? 'text-green-700' : 'text-destructive'}`}>{msg.text}</p>}
      <div className="flex gap-2">
        <Button type="submit" disabled={pending}>{pending ? 'Création…' : 'Créer le compte'}</Button>
        <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Annuler</Button>
      </div>
    </form>
  )
}
