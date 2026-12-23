import { useState } from 'react'
import type React from 'react'
import { rpcFetch } from '../lib/supabase'

type Client = { id: string; name: string; member: boolean; creator: boolean }
type Access = { all: boolean; clients: Client[] }

const msg = (e: unknown) => { const t = e instanceof Error ? e.message : String(e); const m = /"message":"([^"]+)"/.exec(t); return m ? m[1] : t }

/** Paramètres › Équipe (admin) : les clients d'un membre. Coché = il voit tous les projets du client. */
export default function MemberClients({ userId, name }: { userId: string; name: string }) {
  const [open, setOpen] = useState(false)
  const [pos, setPos] = useState<{ top: number; right: number }>({ top: 0, right: 8 })
  const [access, setAccess] = useState<Access | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function load() {
    try { setAccess(await rpcFetch('admin_member_access', { p_user_id: userId }) as Access) } catch (e) { setError(msg(e)) }
  }
  async function toggleOpen(e: React.MouseEvent<HTMLButtonElement>) {
    const r = e.currentTarget.getBoundingClientRect()
    setPos({ top: Math.min(r.bottom + 4, window.innerHeight - 340), right: Math.max(8, window.innerWidth - r.right) })
    setOpen(o => !o); if (!access) await load()
  }
  async function run(fn: string, args: Record<string, unknown>) {
    setBusy(true); setError(null)
    try { await rpcFetch(fn, args) } catch (e) { setError(msg(e)) }
    await load()
    setBusy(false)
  }

  const count = access?.clients.filter(c => c.member).length ?? 0
  return (
    <span style={{ position: 'relative' }}>
      <button className="icon-btn" title={`Clients de ${name}`} aria-expanded={open} onClick={toggleOpen}>🗂</button>
      {open && (
        <div className="group" style={{ position: 'fixed', right: pos.right, top: pos.top, zIndex: 50, width: 280, background: 'var(--surface)', boxShadow: '0 8px 24px rgba(0,0,0,.15)', padding: 12, borderRadius: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <strong className="small">Clients de {name}</strong>
          <span className="muted tiny-11">Coché : {name} voit tous les projets de ce client.</span>
          {!access ? <span className="muted small">Chargement…</span> : (
            <>
              <div style={{ maxHeight: 240, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 2 }}>
                {access.clients.map(c => (
                  <label key={c.id} className="row gap6 small">
                    <input type="checkbox" checked={c.member} disabled={busy || c.creator} onChange={e => run('admin_set_member_client', { p_user_id: userId, p_project_id: c.id, p_value: e.target.checked })} />
                    <span className="ellipsis grow">{c.name}</span>
                    {c.creator && <span className="muted tiny-11">créateur</span>}
                  </label>
                ))}
              </div>
              <span className="muted tiny-11">{count} client{count > 1 ? 's' : ''} sur {access.clients.length}</span>
            </>
          )}
          {error && <p className="error">{error}</p>}
          <button className="link-muted tiny-11" style={{ alignSelf: 'flex-start' }} onClick={() => setOpen(false)}>Fermer</button>
        </div>
      )}
    </span>
  )
}
