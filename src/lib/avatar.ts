// Photo de profil : recadrage carré + réduction à 256 px en JPEG, avant envoi.
// Copie identique dans desktop-windows.

export const AVATAR_BUCKET = 'avatars'

/** Recadre au centre en carré et réduit à `size` px (JPEG ~85 %). */
export async function squareAvatar(file: File, size = 256): Promise<Blob> {
  if (!file.type.startsWith('image/')) throw new Error('Choisis une image (JPG, PNG…).')
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => {
      const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('Image illisible.')); i.src = url
    })
    const side = Math.min(img.naturalWidth, img.naturalHeight)
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = size
    const ctx = canvas.getContext('2d')!
    ctx.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, size, size)
    return await new Promise<Blob>((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('Conversion impossible.'))), 'image/jpeg', 0.85))
  } finally {
    URL.revokeObjectURL(url)
  }
}

/** Chemin unique dans le dossier de l'utilisateur (un nouveau nom à chaque fois = pas de cache périmé). */
export const avatarPath = (uid: string) => `${uid}/${Date.now()}.jpg`

/** Personnes présentes (Realtime Presence) : une entrée par personne, même si plusieurs fenêtres. */
export type PresenceUser = { id: string; name: string; color: string | null; avatar_url: string | null }
export function uniquePresence(state: Record<string, PresenceUser[]>): PresenceUser[] {
  const seen = new Map<string, PresenceUser>()
  for (const list of Object.values(state)) for (const p of list) if (p?.id && !seen.has(p.id)) seen.set(p.id, p)
  return [...seen.values()].sort((a, b) => a.name.localeCompare(b.name, 'fr'))
}
