import { useCallback, useEffect, useState } from 'react'
import * as api from '../lib/api'
import type { Client } from '../lib/types'
import { parseNum } from '../lib/types'
import { ConfirmDialog, Modal, Spinner } from './ui'

const EMPTY = { name: '', contact_name: '', email: '', phone: '', tjm: '', notes: '' }

export default function ClientsTab() {
  const [clients, setClients] = useState<Client[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [editing, setEditing] = useState<{ id?: string } & typeof EMPTY | null>(null)
  const [saving, setSaving] = useState(false)
  const [toDelete, setToDelete] = useState<Client | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    try { setClients(await api.getClients()) } catch (e) { setError(e instanceof Error ? e.message : String(e)) } finally { setLoading(false) }
  }, [])
  useEffect(() => { load() }, [load])

  async function save() {
    if (!editing || !editing.name.trim()) return
    setSaving(true)
    setError(null)
    try {
      await api.saveClient({
        id: editing.id,
        name: editing.name.trim(),
        contact_name: editing.contact_name.trim() || null,
        email: editing.email.trim() || null,
        phone: editing.phone.trim() || null,
        tjm: parseNum(editing.tjm),
        notes: editing.notes.trim() || null,
      })
      setEditing(null)
      await load()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setSaving(false)
    }
  }

  async function remove() {
    if (!toDelete) return
    try { await api.deleteClient(toDelete.id); setToDelete(null); await load() } catch (e) { setError(e instanceof Error ? e.message : String(e)) }
  }

  const set = (k: keyof typeof EMPTY) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setEditing(ed => ed && { ...ed, [k]: e.target.value })

  return (
    <div className="stack16">
      <div className="row">
        <h3>Clients</h3>
        <div className="spacer" />
        <button className="btn btn-accent btn-small" onClick={() => setEditing({ ...EMPTY })}>+ Nouveau client</button>
      </div>
      {loading ? <Spinner /> : clients.length === 0 ? (
        <p className="muted small">Aucun client. Ajoutez-en un puis rattachez-le à vos projets (page du projet).</p>
      ) : (
        <div className="stack1">
          {clients.map(c => (
            <div key={c.id} className="project-line">
              <div className="stack2 grow min0">
                <span className="small strong">{c.name}</span>
                <span className="muted tiny-11 ellipsis">{[c.contact_name, c.email, c.phone].filter(Boolean).join(' · ') || '—'}</span>
              </div>
              {c.tjm != null && <span className="pill-muted">TJM {c.tjm.toLocaleString('fr-FR')} €</span>}
              <button className="btn btn-bordered btn-small" onClick={() => setEditing({ id: c.id, name: c.name, contact_name: c.contact_name ?? '', email: c.email ?? '', phone: c.phone ?? '', tjm: c.tjm != null ? String(c.tjm) : '', notes: c.notes ?? '' })}>✎</button>
              <button className="btn btn-bordered btn-small tint-red" onClick={() => setToDelete(c)}>🗑</button>
            </div>
          ))}
        </div>
      )}
      {error && <p className="error">{error}</p>}

      <Modal open={editing != null} onClose={() => setEditing(null)} width={460}>
        {editing && (
          <>
            <div className="modal-header"><h2>{editing.id ? 'Modifier le client' : 'Nouveau client'}</h2><button className="icon-btn" onClick={() => setEditing(null)}>✕</button></div>
            <div className="modal-body stack12">
              <label className="field"><span className="field-label-sm">Nom *</span><input className="input" value={editing.name} onChange={set('name')} /></label>
              <label className="field"><span className="field-label-sm">Contact</span><input className="input" value={editing.contact_name} onChange={set('contact_name')} /></label>
              <div className="row gap12">
                <label className="field grow"><span className="field-label-sm">E-mail</span><input className="input" value={editing.email} onChange={set('email')} /></label>
                <label className="field grow"><span className="field-label-sm">Téléphone</span><input className="input" value={editing.phone} onChange={set('phone')} /></label>
              </div>
              <label className="field"><span className="field-label-sm">TJM négocié (€ HT / jour)</span><input className="input" placeholder="ex. 450" value={editing.tjm} onChange={set('tjm')} /></label>
              <label className="field"><span className="field-label-sm">Notes</span><textarea className="input" rows={3} value={editing.notes} onChange={set('notes')} /></label>
              <div className="row gap8">
                <button className="btn btn-accent" disabled={saving || !editing.name.trim()} onClick={save}>{saving ? '…' : 'Enregistrer'}</button>
                <button className="btn btn-bordered" onClick={() => setEditing(null)}>Annuler</button>
              </div>
            </div>
          </>
        )}
      </Modal>
      <ConfirmDialog open={toDelete != null} title={`Supprimer « ${toDelete?.name ?? ''} » ?`} message="Les projets rattachés resteront, sans client." confirmLabel="Supprimer" danger onConfirm={remove} onCancel={() => setToDelete(null)} />
    </div>
  )
}
