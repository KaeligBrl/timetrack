// Fichiers des projets (bucket privé « project-files », dossier = id du projet).
// Copie identique dans desktop-windows.

export const FILES_BUCKET = 'project-files'
export const MAX_FILE_BYTES = 50 * 1024 * 1024

export type BranchFile = { id: string; branch_id: string; name: string; path: string; size: number; mime: string | null; uploaded_by: string | null; created_at: string }

/** Chemin de stockage : <projet>/<horodatage>-<nom nettoyé> (les accents/espaces gênent les clés de stockage). */
export function filePath(branchId: string, name: string, now = Date.now()): string {
  const clean = name.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9._-]+/g, '_').replace(/_+/g, '_').slice(-120) || 'fichier'
  return `${branchId}/${now}-${clean}`
}

export function fileSize(n: number): string {
  if (n < 1024) return `${n} o`
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} Ko`
  return `${(n / 1024 / 1024).toFixed(1).replace('.', ',')} Mo`
}

export function fileIcon(name: string, mime?: string | null): string {
  const ext = name.split('.').pop()?.toLowerCase() ?? ''
  if (mime?.startsWith('image/') || ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'heic'].includes(ext)) return '🖼️'
  if (ext === 'pdf') return '📕'
  if (['doc', 'docx', 'odt', 'pages', 'txt', 'rtf'].includes(ext)) return '📝'
  if (['xls', 'xlsx', 'csv', 'ods', 'numbers'].includes(ext)) return '📊'
  if (['ppt', 'pptx', 'key', 'odp'].includes(ext)) return '📽️'
  if (['zip', 'rar', '7z', 'gz'].includes(ext)) return '🗜️'
  if (mime?.startsWith('video/') || ['mp4', 'mov', 'avi'].includes(ext)) return '🎬'
  return '📄'
}
