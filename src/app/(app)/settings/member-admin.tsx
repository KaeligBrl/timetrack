'use client'
import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { createBrowserClient } from '@/lib/supabase/client'
import { setAdminAction } from './actions'

/** Actions d'un admin sur un collègue : rôle, et déblocage si le téléphone est perdu. */
export function MemberAdmin({ userId, isAdmin, hasMfa }: { userId: string; isAdmin: boolean; hasMfa: boolean }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [confirm, setConfirm] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const run = (fn: () => Promise<{ error?: string }>) => start(async () => { const r = await fn(); setError(r.error ?? null); setConfirm(false); router.refresh() })
  const cls = 'text-xs text-muted-foreground hover:text-foreground hover:underline disabled:opacity-50'
  return (
    <span className="flex flex-wrap items-center justify-end gap-3">
      {error && <span role="alert" className="text-xs text-destructive">{error}</span>}
      <button type="button" className={cls} disabled={pending} onClick={() => run(() => setAdminAction(userId, !isAdmin))}>{isAdmin ? 'Retirer admin' : 'Nommer admin'}</button>
      {hasMfa && (confirm
        ? <span className="flex gap-2 text-xs">Retirer sa double authentification ?
            <button type="button" className="font-medium text-destructive hover:underline" disabled={pending} onClick={() => run(async () => {
              const { data: { session } } = await createBrowserClient().auth.getSession()
              const res = await fetch('/api/admin/reset-mfa', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token ?? ''}` }, body: JSON.stringify({ user_id: userId }) })
              return res.ok ? {} : ((await res.json().catch(() => ({ error: 'Erreur du serveur' }))) as { error?: string })
            })}>Oui</button>
            <button type="button" className={cls} onClick={() => setConfirm(false)}>Non</button></span>
        : <button type="button" className={cls} onClick={() => setConfirm(true)}>Téléphone perdu</button>)}
    </span>
  )
}
