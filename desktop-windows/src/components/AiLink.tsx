import { useState } from 'react'
import { createAiKey, setBranchAiSite } from '../lib/api'
import { aiHooksSettings } from '../lib/ai-hooks'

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

  async function saveSite() {
    setError(null)
    try { setSite((await setBranchAiSite(branchId, site)) ?? ''); setSaved(true); setTimeout(() => setSaved(false), 2000); await onChanged() } catch (e) { setError(msg(e)) }
  }
  async function createKey() {
    setError(null)
    try { setSettings(aiHooksSettings(import.meta.env.VITE_SUPABASE_URL as string, import.meta.env.VITE_SUPABASE_ANON_KEY as string, await createAiKey())) } catch (e) { setError(msg(e)) }
  }
  async function copy() {
    if (!settings) return
    try { await navigator.clipboard.writeText(settings); setCopied(true); setTimeout(() => setCopied(false), 2000) } catch { /* sélection manuelle */ }
  }

  return (
    <span>
      <button className="link-muted tiny-11" onClick={e => { const r = e.currentTarget.getBoundingClientRect(); setPos({ top: Math.min(r.bottom + 4, window.innerHeight - 420), right: Math.max(8, window.innerWidth - r.right) }); setOpen(o => !o) }}>
        {aiSite || 'Relier à Claude'}
      </button>
      {open && (
        <div style={{ position: 'fixed', top: pos.top, right: pos.right, zIndex: 50, width: 300, background: 'var(--surface)', boxShadow: '0 8px 24px rgba(0,0,0,.15)', padding: 12, borderRadius: 10, display: 'flex', flexDirection: 'column', gap: 8, textAlign: 'left' }}>
          <strong className="small">Chrono IA (Claude Code + WP Vibe)</strong>
          <span className="muted tiny-11">Quand Claude travaille sur ce site avec WP Vibe, le temps s'ajoute ici.</span>
          <span className="tiny-11">Site WordPress</span>
          <div className="row gap6">
            <input className="input" style={{ flex: 1, minWidth: 0 }} value={site} onChange={e => setSite(e.target.value)} placeholder="client-dupont.fr" />
            <button className="btn btn-small" onClick={saveSite}>{saved ? '✓' : 'OK'}</button>
          </div>
          <strong className="tiny-11" style={{ borderTop: '1px solid var(--border, #eee)', paddingTop: 8 }}>Réglage Claude Code (une seule fois)</strong>
          {!settings ? (
            <button className="btn btn-grey btn-small" onClick={createKey}>Créer ma clé</button>
          ) : (
            <>
              <span className="tiny-11">À ajouter dans <code>~/.claude/settings.json</code> sur ton Mac (ou demande à Claude Code de le faire). Affiché une seule fois ; une nouvelle clé remplace l'ancienne.</span>
              <textarea readOnly value={settings} rows={6} className="mono" style={{ fontSize: 10, width: '100%' }} onFocus={e => e.currentTarget.select()} />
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
