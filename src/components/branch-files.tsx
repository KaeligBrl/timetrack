'use client'
import { useRef, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { createBrowserClient } from '@/lib/supabase/client'
import { FILES_BUCKET, MAX_FILE_BYTES, fileIcon, filePath, fileSize, type BranchFile } from '@/lib/files'
import { PersonDot } from '@/components/avatars-context'
import { addBranchFileAction, branchFileUrlAction, deleteBranchFileAction } from '@/app/(app)/clients/[id]/projets/[tacheId]/actions'

/** Fichiers du projet : glisser-déposer ou bouton, téléchargement, suppression. */
export function BranchFiles({ branchId, files, names }: { branchId: string; files: BranchFile[]; names: Record<string, string> }) {
  const router = useRouter()
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [over, setOver] = useState(false)
  const [confirm, setConfirm] = useState<string | null>(null)
  const [, start] = useTransition()

  async function upload(list: FileList | File[]) {
    setError(null)
    const supabase = createBrowserClient()
    for (const f of Array.from(list)) {
      if (f.size > MAX_FILE_BYTES) { setError(`« ${f.name} » dépasse 50 Mo.`); continue }
      setBusy(f.name)
      const path = filePath(branchId, f.name)
      const { error: e1 } = await supabase.storage.from(FILES_BUCKET).upload(path, f, { contentType: f.type || undefined })
      if (e1) { setError(`Envoi impossible : ${e1.message}`); continue }
      const r = await addBranchFileAction({ branch_id: branchId, name: f.name, path, size: f.size, mime: f.type || null })
      if (r.error) setError(r.error)
    }
    setBusy(null)
    if (input.current) input.current.value = ''
    router.refresh()
  }

  async function open(f: BranchFile) {
    const r = await branchFileUrlAction(f.path, f.name)
    if (r.url) window.location.href = r.url; else setError(r.error ?? 'Lien indisponible')
  }

  return (
    <div
      onDragOver={(e) => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); if (e.dataTransfer.files.length) upload(e.dataTransfer.files) }}
      className={`space-y-2 rounded-md ${over ? 'ring-2 ring-primary' : ''}`}>
      {files.length === 0 && <p className="text-sm text-muted-foreground">Aucun fichier. Glisse des fichiers ici ou utilise le bouton.</p>}
      <ul className="divide-y">
        {files.map((f) => (
          <li key={f.id} className="flex items-center gap-3 py-2 text-sm">
            <span className="text-lg">{fileIcon(f.name, f.mime)}</span>
            <button type="button" onClick={() => open(f)} className="min-w-0 flex-1 truncate text-left font-medium hover:underline" title="Télécharger">{f.name}</button>
            <span className="text-xs text-muted-foreground">{fileSize(f.size)}</span>
            {f.uploaded_by && <PersonDot id={f.uploaded_by} name={names[f.uploaded_by]} size={20} />}
            <span className="w-20 text-right text-xs text-muted-foreground">{new Date(f.created_at).toLocaleDateString('fr-FR')}</span>
            {confirm === f.id ? (
              <span className="flex gap-2 text-xs">
                <button type="button" className="font-medium text-destructive hover:underline" onClick={() => { setConfirm(null); start(async () => { const r = await deleteBranchFileAction(f.id); if (r.error) setError(r.error); router.refresh() }) }}>Oui</button>
                <button type="button" className="text-muted-foreground hover:underline" onClick={() => setConfirm(null)}>Non</button>
              </span>
            ) : <button type="button" title="Supprimer" onClick={() => setConfirm(f.id)} className="text-muted-foreground hover:text-destructive">✕</button>}
          </li>
        ))}
      </ul>
      <input ref={input} type="file" multiple className="hidden" onChange={(e) => e.target.files && upload(e.target.files)} />
      <div className="flex items-center gap-3">
        <button type="button" disabled={!!busy} onClick={() => input.current?.click()} className="rounded-md border px-3 py-1.5 text-sm font-medium hover:bg-muted disabled:opacity-50">
          {busy ? `Envoi de ${busy}…` : '+ Ajouter des fichiers'}
        </button>
        <span className="text-xs text-muted-foreground">50 Mo max par fichier</span>
      </div>
      {error && <p className="text-sm text-destructive">{error}</p>}
    </div>
  )
}
