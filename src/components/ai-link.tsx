'use client'
import { useState } from 'react'
import { createBrowserClient } from '@/lib/supabase/client'
import { aiHooksSettings } from '@/lib/ai-hooks'

/** Bouton « Relier à Claude » : crée une clé et donne les réglages Claude Code à coller. */
export function AiLink({ branchId }: { branchId: string }) {
  const [open, setOpen] = useState(false)
  const [settings, setSettings] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  async function create() {
    setError(null)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data, error } = await (createBrowserClient().rpc as any)('create_ai_link', { p_branch_id: branchId })
    if (error) { setError(error.message); return }
    setSettings(aiHooksSettings(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, data as string))
  }

  async function copy() {
    if (!settings) return
    try { await navigator.clipboard.writeText(settings); setCopied(true); setTimeout(() => setCopied(false), 2000) } catch { /* sélection manuelle */ }
  }

  return (
    <span className="relative">
      <button type="button" onClick={() => setOpen((o) => !o)} className="text-xs text-muted-foreground hover:text-foreground hover:underline">Relier à Claude</button>
      {open && (
        <div className="absolute right-0 z-30 mt-1 w-80 space-y-2 rounded-lg border bg-background p-3 text-left text-xs shadow-lg">
          <p className="text-sm font-medium">Chrono IA (Claude Code)</p>
          <p className="text-muted-foreground">Le temps compte quand Claude travaille dans le dossier du site, et s&apos;ajoute au temps passé.</p>
          {!settings ? (
            <button type="button" onClick={create} className="rounded-md bg-primary px-2 py-1 text-primary-foreground">Créer la clé</button>
          ) : (
            <>
              <p>Colle ceci dans <code>.claude/settings.local.json</code> du dossier du site (ou demande à Claude de le faire). La clé n&apos;est affichée qu&apos;une fois.</p>
              <textarea readOnly value={settings} rows={6} className="w-full rounded border bg-muted/40 p-1 font-mono text-[10px]" onFocus={(e) => e.currentTarget.select()} />
              <button type="button" onClick={copy} className="rounded-md border px-2 py-1">{copied ? 'Copié ✓' : 'Copier'}</button>
            </>
          )}
          {error && <p role="alert" className="text-destructive">{error}</p>}
          <button type="button" onClick={() => setOpen(false)} className="block text-muted-foreground hover:underline">Fermer</button>
        </div>
      )}
    </span>
  )
}
