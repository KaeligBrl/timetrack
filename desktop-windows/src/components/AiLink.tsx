import { useState } from 'react'
import { createAiLink } from '../lib/api'
import { aiHooksSettings } from '../lib/ai-hooks'

const msg = (e: unknown) => { const t = e instanceof Error ? e.message : String(e); const m = /"message":"([^"]+)"/.exec(t); return m ? m[1] : t }

/** Bouton « Relier à Claude » : crée une clé et donne les réglages Claude Code à coller. */
export default function AiLink({ branchId }: { branchId: string }) {
  const [open, setOpen] = useState(false)
  const [settings, setSettings] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  async function create() {
    setError(null)
    try {
      const token = await createAiLink(branchId)
      setSettings(aiHooksSettings(import.meta.env.VITE_SUPABASE_URL as string, import.meta.env.VITE_SUPABASE_ANON_KEY as string, token))
    } catch (e) { setError(msg(e)) }
  }

  async function copy() {
    if (!settings) return
    try { await navigator.clipboard.writeText(settings); setCopied(true); setTimeout(() => setCopied(false), 2000) } catch { /* sélection manuelle */ }
  }

  return (
    <span style={{ position: 'relative' }}>
      <button className="link-muted tiny-11" onClick={() => setOpen(o => !o)}>Relier à Claude</button>
      {open && (
        <div style={{ position: 'absolute', right: 0, top: '100%', zIndex: 30, width: 300, background: 'var(--surface)', boxShadow: '0 8px 24px rgba(0,0,0,.15)', padding: 12, borderRadius: 10, display: 'flex', flexDirection: 'column', gap: 8, textAlign: 'left' }}>
          <strong className="small">Chrono IA (Claude Code)</strong>
          <span className="muted tiny-11">Le temps compte quand Claude travaille dans le dossier du site, et s'ajoute au temps passé.</span>
          {!settings ? (
            <button className="btn btn-small" onClick={create}>Créer la clé</button>
          ) : (
            <>
              <span className="tiny-11">Colle ceci dans <code>.claude/settings.local.json</code> du dossier du site (ou demande à Claude de le faire). La clé n'est affichée qu'une fois.</span>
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
