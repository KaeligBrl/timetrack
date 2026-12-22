'use client'
import { useState } from 'react'
import { createBrowserClient } from '@/lib/supabase/client'

type Client = { id: string; name: string; member: boolean; creator: boolean }
type Access = { all: boolean; clients: Client[] }

/** Paramètres › Équipe (admin) : les clients d'un membre. Coché = il voit tous les projets du client. */
export function MemberClients({ userId, name }: { userId: string; name: string }) {
  const [open, setOpen] = useState(false)
  const [access, setAccess] = useState<Access | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rpc = (fn: string, args: Record<string, unknown>) => (createBrowserClient().rpc as any)(fn, args)

  async function load() {
    const { data, error } = await rpc('admin_member_access', { p_user_id: userId })
    if (error) { setError(error.message); return }
    setAccess(data as Access)
  }

  async function toggleOpen() {
    setOpen((o) => !o)
    if (!access) await load()
  }

  async function run(fn: string, args: Record<string, unknown>) {
    setBusy(true); setError(null)
    const { error } = await rpc(fn, args)
    if (error) setError(error.message)
    await load()
    setBusy(false)
  }

  const count = access?.clients.filter((c) => c.member).length ?? 0
  return (
    <span className="relative">
      <button type="button" onClick={toggleOpen} aria-expanded={open} title={`Clients de ${name}`}
        className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground">🗂</button>
      {open && (
        <div className="absolute right-0 z-30 mt-1 w-72 space-y-2 rounded-lg border bg-background p-3 text-left shadow-lg">
          <p className="text-sm font-medium">Clients de {name}</p>
          <p className="text-xs text-muted-foreground">Coché : {name} voit tous les projets de ce client.</p>
          {!access ? <p className="text-xs text-muted-foreground">Chargement…</p> : (
            <>
              <label className="flex items-center gap-2 rounded-md bg-muted/50 px-2 py-1.5 text-sm font-medium">
                <input type="checkbox" checked={access.all} disabled={busy}
                  onChange={(e) => run('admin_set_all_clients', { p_user_id: userId, p_value: e.target.checked })} />
                Tous les clients, y compris les nouveaux
              </label>
              <div className="max-h-60 space-y-0.5 overflow-y-auto">
                {access.clients.map((c) => (
                  <label key={c.id} className="flex items-center gap-2 rounded px-2 py-1 text-sm hover:bg-muted/40">
                    <input type="checkbox" checked={c.member} disabled={busy || c.creator}
                      onChange={(e) => run('admin_set_member_client', { p_user_id: userId, p_project_id: c.id, p_value: e.target.checked })} />
                    <span className="truncate">{c.name}</span>
                    {c.creator && <span className="ml-auto text-[10px] text-muted-foreground">créateur</span>}
                  </label>
                ))}
              </div>
              <p className="text-xs text-muted-foreground">{count} client{count > 1 ? 's' : ''} sur {access.clients.length}</p>
            </>
          )}
          {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
          <button type="button" onClick={() => setOpen(false)} className="text-xs text-muted-foreground hover:text-foreground hover:underline">Fermer</button>
        </div>
      )}
    </span>
  )
}
