import { useCallback, useEffect, useRef, useState } from 'react'
import { openUrl } from '@tauri-apps/plugin-opener'
import { supabase } from '../lib/supabase'
import { FILES_BUCKET, MAX_FILE_BYTES, fileIcon, filePath, fileSize, type BranchFile } from '../lib/files'
import { PersonDot } from './ui'

/** Fichiers du projet : ajout, téléchargement (ouvre le navigateur), suppression. */
export default function BranchFiles({ branchId }: { branchId: string }) {
  const [files, setFiles] = useState<BranchFile[]>([])
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [confirm, setConfirm] = useState<string | null>(null)
  const input = useRef<HTMLInputElement>(null)

  const load = useCallback(async () => {
    const { data, error } = await supabase.from('branch_files').select('id, branch_id, name, path, size, mime, uploaded_by, created_at').eq('branch_id', branchId).order('created_at', { ascending: false })
    if (error) setError(error.message); else setFiles((data ?? []) as BranchFile[])
  }, [branchId])
  useEffect(() => { load() }, [load])

  async function upload(list: FileList) {
    setError(null)
    for (const f of Array.from(list)) {
      if (f.size > MAX_FILE_BYTES) { setError(`« ${f.name} » dépasse 50 Mo.`); continue }
      setBusy(f.name)
      const path = filePath(branchId, f.name)
      const up = await supabase.storage.from(FILES_BUCKET).upload(path, f, { contentType: f.type || undefined })
      if (up.error) { setError(`Envoi impossible : ${up.error.message}`); continue }
      const ins = await supabase.from('branch_files').insert({ branch_id: branchId, name: f.name, path, size: f.size, mime: f.type || null })
      if (ins.error) setError(ins.error.message)
    }
    setBusy(null)
    if (input.current) input.current.value = ''
    load()
  }

  async function open(f: BranchFile) {
    const { data, error } = await supabase.storage.from(FILES_BUCKET).createSignedUrl(f.path, 600, { download: f.name })
    if (error || !data) return setError(error?.message ?? 'Lien indisponible')
    openUrl(data.signedUrl).catch(e => setError(String(e)))
  }

  async function remove(f: BranchFile) {
    setConfirm(null)
    await supabase.storage.from(FILES_BUCKET).remove([f.path])
    const { error } = await supabase.from('branch_files').delete().eq('id', f.id)
    if (error) setError(error.message)
    load()
  }

  return (
    <div className="stack8">
      {files.length === 0 && <p className="muted small">Aucun fichier.</p>}
      {files.map(f => (
        <div key={f.id} className="row gap10 align-center file-row">
          <span style={{ fontSize: 18 }}>{fileIcon(f.name, f.mime)}</span>
          <button className="link-accent grow min0 file-name" title="Télécharger" onClick={() => open(f)}>{f.name}</button>
          <span className="muted tiny-11">{fileSize(f.size)}</span>
          {f.uploaded_by && <PersonDot id={f.uploaded_by} size={20} />}
          <span className="muted tiny-11" style={{ width: 70, textAlign: 'right' }}>{new Date(f.created_at).toLocaleDateString('fr-FR')}</span>
          {confirm === f.id
            ? <span className="row gap6 tiny-11"><button className="link-accent text-red" onClick={() => remove(f)}>Oui</button><button className="link-muted" onClick={() => setConfirm(null)}>Non</button></span>
            : <button className="icon-btn muted" title="Supprimer" onClick={() => setConfirm(f.id)}>✕</button>}
        </div>
      ))}
      <input ref={input} type="file" multiple hidden onChange={e => e.target.files && upload(e.target.files)} />
      <div className="row gap10 align-center">
        <button className="btn btn-bordered btn-small" disabled={!!busy} onClick={() => input.current?.click()}>{busy ? `Envoi de ${busy}…` : '+ Ajouter des fichiers'}</button>
        <span className="muted tiny-11">50 Mo max par fichier</span>
      </div>
      {error && <p className="error">{error}</p>}
    </div>
  )
}
