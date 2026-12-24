import { useState } from 'react'
import { createAiKey, setBranchAiSite, getAiStatus, revokeAiKey } from '../lib/api'
import { aiConnectorUrl, aiState, aiStateLabel, type AiStatus } from '../lib/ai-connector'
import { WEB_URL } from '../lib/config'

const msg = (e: unknown) => { const t = e instanceof Error ? e.message : String(e); const m = /"message":"([^"]+)"/.exec(t); return m ? m[1] : t }

/** Chrono IA : relie la tâche à un site WordPress (WP Vibe) + clé Claude Code personnelle. */
export default function AiLink({ branchId, aiSite, onChanged }: { branchId: string; aiSite: string | null; onChanged: () => Promise<void> }) {
  const [open, setOpen] = useState(false)
  const [pos, setPos] = useState({ top: 0, right: 8 })
  const [site, setSite] = useState(aiSite ?? '')
  const [saved, setSaved] = useState(false)
  const [settings, setSettings] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [status, setStatus] = useState<AiStatus | null>(null)

  async function loadStatus() { try { setStatus(await getAiStatus()) } catch { /* ignoré */ } }
  async function disconnect() {
    setError(null)
    try { await revokeAiKey(); setSettings(null); await loadStatus() } catch (e) { setError(msg(e)) }
  }

  async function saveSite() {
    setError(null)
    try { setSite((await setBranchAiSite(branchId, site)) ?? ''); setSaved(true); setTimeout(() => setSaved(false), 2000); await onChanged() } catch (e) { setError(msg(e)) }
  }
  async function createKey() {
    setError(null)
    try { setSettings(aiConnectorUrl(WEB_URL, await createAiKey())); await loadStatus() } catch (e) { setError(msg(e)) }
  }
  async function copy() {
    if (!settings) return
    try { await navigator.clipboard.writeText(settings); setCopied(true); setTimeout(() => setCopied(false), 2000) } catch { /* sélection manuelle */ }
  }

  return (
    <span>
      <button className="link-muted tiny-11" onClick={e => { const r = e.currentTarget.getBoundingClientRect(); setPos({ top: Math.min(r.bottom + 4, window.innerHeight - 420), right: Math.max(8, window.innerWidth - r.right) }); setOpen(o => { if (!o) void loadStatus(); return !o }) }}>
        {aiSite || 'Relier à Claude'}
      </button>
      {open && (
        <div style={{ position: 'fixed', top: pos.top, right: pos.right, zIndex: 50, width: 300, background: 'var(--surface)', boxShadow: '0 8px 24px rgba(0,0,0,.15)', padding: 12, borderRadius: 10, display: 'flex', flexDirection: 'column', gap: 8, textAlign: 'left' }}>
          <strong className="small">Chrono IA (Claude + WP Vibe)</strong>
          <span className="muted tiny-11">Quand Claude travaille sur ce site avec WP Vibe, le temps s'ajoute ici.</span>
          <span className="tiny-11">Site WordPress</span>
          <div className="row gap6">
            <input className="input" style={{ flex: 1, minWidth: 0 }} value={site} onChange={e => setSite(e.target.value)} placeholder="client-dupont.fr" />
            <button className="btn btn-small" onClick={saveSite}>{saved ? '✓' : 'OK'}</button>
          </div>
          <strong className="tiny-11" style={{ borderTop: '1px solid var(--border, #eee)', paddingTop: 8 }}>Connecteur Claude (une seule fois)</strong>
          {status && (
            <span className="row gap6 tiny-11" role="status">
              <span aria-hidden style={{ width: 8, height: 8, borderRadius: 4, flex: 'none', background: { none: '#aaa', never: '#f59e0b', connected: '#10b981', disconnected: '#ef4444' }[aiState(status)] }} />
              {aiStateLabel(status)}
            </span>
          )}
          {!settings ? (
            <div className="row gap6">
              <button className="btn btn-grey btn-small" onClick={createKey}>{status?.has_key ? 'Recréer le connecteur' : 'Créer mon connecteur'}</button>
              {status?.has_key && <button className="btn btn-grey btn-small" style={{ color: 'var(--danger, #c00)' }} onClick={disconnect}>Déconnecter</button>}
            </div>
          ) : (
            <>
              <span className="tiny-11">Dans Claude : Paramètres › Connecteurs › Ajouter un connecteur personnalisé, nom « Sheb'app », colle cette adresse. Elle est secrète et affichée une seule fois ; en recréer une désactive l'ancienne.</span>
              <textarea readOnly value={settings} rows={3} className="mono" style={{ fontSize: 10, width: '100%' }} onFocus={e => e.currentTarget.select()} />
              <button className="btn btn-grey btn-small" onClick={copy}>{copied ? 'Copié ✓' : 'Copier'}</button>
            </>
          )}
          {error && <span role="alert" className="tiny-11" style={{ color: 'var(--danger, #c00)' }}>{error}</span>}
          <button className="link-muted tiny-11" onClick={() => setOpen(false)}>Fermer</button>
        </div>
      )}
    </span>
  )
}
