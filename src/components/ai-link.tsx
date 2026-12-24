'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createBrowserClient } from '@/lib/supabase/client'
import { aiConnectorUrl, aiState, aiStateLabel, type AiStatus } from '@/lib/ai-connector'

/** Chrono IA : relie la tâche à un site WordPress (WP Vibe) + clé Claude Code personnelle. */
export function AiLink({ branchId, aiSite }: { branchId: string; aiSite: string | null }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [pos, setPos] = useState<{ top: number; right: number } | undefined>()
  const [site, setSite] = useState(aiSite ?? '')
  const [saved, setSaved] = useState(false)
  const [settings, setSettings] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [status, setStatus] = useState<AiStatus | null>(null)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rpc = (fn: string, args: Record<string, unknown>) => (createBrowserClient().rpc as any)(fn, args)

  async function loadStatus() {
    const { data } = await rpc('my_ai_status', {})
    setStatus((data as AiStatus | null) ?? null)
  }

  async function disconnect() {
    setError(null)
    const { error } = await rpc('revoke_ai_key', {})
    if (error) { setError(error.message); return }
    setSettings(null); await loadStatus()
  }

  async function saveSite() {
    setError(null)
    const { data, error } = await rpc('set_branch_ai_site', { p_branch_id: branchId, p_site: site })
    if (error) { setError(error.message); return }
    setSite((data as string | null) ?? ''); setSaved(true); setTimeout(() => setSaved(false), 2000)
    router.refresh()
  }

  async function createKey() {
    setError(null)
    const { data, error } = await rpc('create_ai_key', {})
    if (error) { setError(error.message); return }
    setSettings(aiConnectorUrl(window.location.origin, data as string))
    await loadStatus()
  }

  async function copy() {
    if (!settings) return
    try { await navigator.clipboard.writeText(settings); setCopied(true); setTimeout(() => setCopied(false), 2000) } catch { /* sélection manuelle */ }
  }

  return (
    <span className="relative">
      <button type="button" onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); setPos({ top: Math.min(r.bottom + 4, window.innerHeight - 420), right: Math.max(8, window.innerWidth - r.right) }); setOpen((o) => { if (!o) void loadStatus(); return !o }) }} className="text-xs text-muted-foreground hover:text-foreground hover:underline">
        {aiSite ? aiSite : 'Relier à Claude'}
      </button>
      {open && (
        <div style={pos} className="fixed z-50 w-80 space-y-2 rounded-lg border bg-background p-3 text-left text-xs shadow-lg">
          <p className="text-sm font-medium">Chrono IA (Claude + WP Vibe)</p>
          <p className="text-muted-foreground">Quand Claude travaille sur ce site avec WP Vibe, le temps s&apos;ajoute ici.</p>
          <label className="block space-y-1">
            <span>Site WordPress</span>
            <div className="flex gap-1">
              <input value={site} onChange={(e) => setSite(e.target.value)} placeholder="client-dupont.fr" className="min-w-0 flex-1 rounded border px-2 py-1" />
              <button type="button" onClick={saveSite} className="rounded-md bg-primary px-2 py-1 text-primary-foreground">{saved ? '✓' : 'OK'}</button>
            </div>
          </label>
          <div className="space-y-1 border-t pt-2">
            <p className="font-medium">Connecteur Claude (une seule fois)</p>
            {status && (
              <p className="flex items-center gap-1.5" role="status">
                <span aria-hidden className={`inline-block size-2 rounded-full ${{ none: 'bg-muted-foreground/40', never: 'bg-amber-500', connected: 'bg-emerald-500', disconnected: 'bg-destructive' }[aiState(status)]}`} />
                {aiStateLabel(status)}
              </p>
            )}
            {!settings ? (
              <div className="flex gap-1">
                <button type="button" onClick={createKey} className="rounded-md border px-2 py-1">{status?.has_key ? 'Recréer le connecteur' : 'Créer mon connecteur'}</button>
                {status?.has_key && <button type="button" onClick={disconnect} className="rounded-md border px-2 py-1 text-destructive">Déconnecter</button>}
              </div>
            ) : (
              <>
                <p>Dans Claude : Paramètres › Connecteurs › Ajouter un connecteur personnalisé, nom « Sheb&apos;app », colle cette adresse. Elle est secrète et affichée une seule fois ; en recréer une désactive l&apos;ancienne.</p>
                <textarea readOnly value={settings} rows={3} className="w-full rounded border bg-muted/40 p-1 font-mono text-[10px]" onFocus={(e) => e.currentTarget.select()} />
                <button type="button" onClick={copy} className="rounded-md border px-2 py-1">{copied ? 'Copié ✓' : 'Copier'}</button>
              </>
            )}
          </div>
          {error && <p role="alert" className="text-destructive">{error}</p>}
          <button type="button" onClick={() => setOpen(false)} className="block text-muted-foreground hover:underline">Fermer</button>
        </div>
      )}
    </span>
  )
}
