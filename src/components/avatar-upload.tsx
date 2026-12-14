'use client'
import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createBrowserClient } from '@/lib/supabase/client'
import { AVATAR_BUCKET, avatarPath, squareAvatar } from '@/lib/avatar'
import { PersonAvatar } from '@/components/person-avatar'
import { Button } from '@/components/ui/button'
import { setAvatarAction } from '@/app/(app)/profile/actions'

export function AvatarUpload({ userId, name, color, initial }: { userId: string; name: string; color: string | null; initial: string | null }) {
  const [url, setUrl] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const router = useRouter()

  async function pick(file: File | undefined) {
    if (!file) return
    setBusy(true); setMsg(null)
    try {
      const blob = await squareAvatar(file)
      const supabase = createBrowserClient()
      const path = avatarPath(userId)
      const { error } = await supabase.storage.from(AVATAR_BUCKET).upload(path, blob, { contentType: 'image/jpeg', upsert: true })
      if (error) throw error
      const pub = supabase.storage.from(AVATAR_BUCKET).getPublicUrl(path).data.publicUrl
      const r = await setAvatarAction(pub)
      if (r.error) throw new Error(r.error)
      setUrl(pub); setMsg({ ok: true, text: 'Photo enregistrée.' }); router.refresh()
    } catch (e) {
      setMsg({ ok: false, text: `Impossible d’enregistrer la photo : ${e instanceof Error ? e.message : e}` })
    } finally {
      setBusy(false); if (input.current) input.current.value = ''
    }
  }

  async function remove() {
    setBusy(true); setMsg(null)
    const r = await setAvatarAction(null)
    setBusy(false)
    if (r.error) setMsg({ ok: false, text: r.error }); else { setUrl(null); router.refresh() }
  }

  return (
    <div className="flex flex-wrap items-center gap-4">
      <PersonAvatar name={name} color={color} src={url} size={72} />
      <input ref={input} type="file" accept="image/*" className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
      <Button type="button" disabled={busy} onClick={() => input.current?.click()}>{busy ? 'Envoi…' : url ? 'Changer la photo' : 'Ajouter une photo'}</Button>
      {url && <Button type="button" variant="ghost" disabled={busy} onClick={remove}>Retirer</Button>}
      {msg && <p className={`w-full text-sm ${msg.ok ? 'text-green-700' : 'text-destructive'}`}>{msg.text}</p>}
    </div>
  )
}
