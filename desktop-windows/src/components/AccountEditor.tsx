import { useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'
import * as api from '../lib/api'
import { Avatar } from './ui'
import { squareAvatar } from '../lib/avatar'

/** Modifier son nom, sa couleur et son mot de passe (Mon profil et Paramètres › Équipe). */
export default function AccountEditor({ onSaved }: { onSaved?: () => void }) {
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [email, setEmail] = useState('')
  const [color, setColor] = useState<string | null>(null)
  const [avatar, setAvatarUrl] = useState<string | null>(null)
  const [photoBusy, setPhotoBusy] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)

  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [savingPwd, setSavingPwd] = useState(false)
  const [pwdMessage, setPwdMessage] = useState<{ ok: boolean; text: string } | null>(null)

  useEffect(() => {
    api.getProfile().then(p => {
      if (!p) return
      setFirstName(p.first_name ?? '')
      setLastName(p.last_name ?? '')
      setEmail(p.email ?? '')
      setColor(p.color ?? null)
      setAvatarUrl(p.avatar_url ?? null)
    }).catch(() => undefined)
  }, [])

  async function saveInfo() {
    if (!firstName.trim() || !lastName.trim()) {
      setMessage({ ok: false, text: 'Le prénom et le nom sont obligatoires.' })
      return
    }
    setSaving(true)
    setMessage(null)
    try {
      await api.updateProfile(firstName.trim(), lastName.trim())
      await api.updateProfileColor(color)
      setMessage({ ok: true, text: 'Modifications enregistrées !' })
      onSaved?.()
    } catch (e) {
      setMessage({ ok: false, text: `Impossible d'enregistrer : ${e instanceof Error ? e.message : e}` })
    } finally {
      setSaving(false)
    }
  }

  async function changePhoto(file: File | undefined) {
    if (!file) return
    setPhotoBusy(true); setMessage(null)
    try {
      setAvatarUrl(await api.setAvatar(await squareAvatar(file)))
      setMessage({ ok: true, text: 'Photo enregistrée !' })
      onSaved?.()
    } catch (e) {
      setMessage({ ok: false, text: `Impossible d'enregistrer la photo : ${e instanceof Error ? e.message : e}` })
    } finally {
      setPhotoBusy(false); if (fileRef.current) fileRef.current.value = ''
    }
  }

  async function removePhoto() {
    setPhotoBusy(true)
    try { await api.setAvatar(null); setAvatarUrl(null); onSaved?.() } catch { /* */ } finally { setPhotoBusy(false) }
  }

  async function savePassword() {
    setPwdMessage(null)
    if (password.length < 8) return setPwdMessage({ ok: false, text: 'Le mot de passe doit contenir au moins 8 caractères.' })
    if (password !== confirm) return setPwdMessage({ ok: false, text: 'Les deux mots de passe ne correspondent pas.' })
    setSavingPwd(true)
    try {
      const { error } = await supabase.auth.updateUser({ password })
      if (error) throw error
      setPassword('')
      setConfirm('')
      setPwdMessage({ ok: true, text: 'Mot de passe modifié.' })
    } catch (e) {
      setPwdMessage({ ok: false, text: `Impossible de modifier le mot de passe : ${e instanceof Error ? e.message : e}` })
    } finally {
      setSavingPwd(false)
    }
  }

  const name = [firstName, lastName].filter(Boolean).join(' ') || email || '?'

  return (
    <div className="stack16">
      <fieldset className="group">
        <h3>Informations personnelles</h3>
        <div className="row gap16 align-start wrap">
          <div className="stack8" style={{ alignItems: 'center' }}>
            <Avatar name={name} size={72} hex={color} src={avatar} />
            <input ref={fileRef} type="file" accept="image/*" hidden onChange={e => changePhoto(e.target.files?.[0])} />
            <button className="btn btn-bordered btn-small" disabled={photoBusy} onClick={() => fileRef.current?.click()}>{photoBusy ? 'Envoi…' : avatar ? 'Changer la photo' : 'Ajouter une photo'}</button>
            {avatar && <button className="btn btn-plain btn-small" disabled={photoBusy} onClick={removePhoto}>Retirer</button>}
          </div>
          <div className="stack12 narrow grow">
            <div className="row gap10">
              <label className="field grow"><span className="field-label">Prénom</span><input className="input" value={firstName} onChange={e => setFirstName(e.target.value)} /></label>
              <label className="field grow"><span className="field-label">Nom</span><input className="input" value={lastName} onChange={e => setLastName(e.target.value)} /></label>
            </div>
            <div className="field">
              <span className="field-label">Ma couleur</span>
              <div className="row gap10 wrap">
                <label className="color-pick">
                  <input type="color" value={color ?? '#0D9488'} onChange={e => setColor(e.target.value.toUpperCase())} />
                  <span>{color ?? 'Automatique'}</span>
                </label>
                {color && <button className="btn btn-plain btn-small" onClick={() => setColor(null)}>Automatique</button>}
              </div>
              <span className="muted tiny-11">Elle identifie vos avatars partout dans Sheb’app, pour toute l'équipe.</span>
            </div>
            <label className="field">
              <span className="field-label">Adresse e-mail</span>
              <input className="input" value={email} disabled />
            </label>
          </div>
        </div>
        {message && <p className={message.ok ? 'accent small' : 'error'}>{message.text}</p>}
        <div><button className="btn btn-accent" disabled={saving} onClick={saveInfo}>{saving ? '…' : 'Enregistrer'}</button></div>
      </fieldset>

      <fieldset className="group">
        <h3>Mot de passe</h3>
        <div className="stack12 narrow">
          <label className="field"><span className="field-label">Nouveau mot de passe</span><input className="input" type="password" autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} /></label>
          <label className="field"><span className="field-label">Confirmer le mot de passe</span><input className="input" type="password" autoComplete="new-password" value={confirm} onChange={e => setConfirm(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') savePassword() }} /></label>
        </div>
        {pwdMessage && <p className={pwdMessage.ok ? 'accent small' : 'error'}>{pwdMessage.text}</p>}
        <div><button className="btn btn-bordered" disabled={savingPwd || !password} onClick={savePassword}>{savingPwd ? '…' : 'Changer le mot de passe'}</button></div>
      </fieldset>
    </div>
  )
}
