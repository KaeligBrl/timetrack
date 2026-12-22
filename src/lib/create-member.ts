import { createAdminClient } from '@/lib/supabase/admin'

export type NewMember = { first_name: string; last_name: string; email: string; password: string }

/** Vérifie la saisie ; renvoie un message d'erreur en français ou null. */
export function checkNewMember(m: Partial<NewMember>): string | null {
  if (!m.first_name?.trim() || !m.last_name?.trim()) return 'Le prénom et le nom sont obligatoires.'
  if (!m.email?.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(m.email.trim())) return 'Adresse e-mail invalide.'
  if (!m.password || m.password.length < 8) return 'Le mot de passe doit contenir au moins 8 caractères.'
  return null
}

/** Crée un compte confirmé (connexion immédiate possible) et remplit son profil. */
export async function createMember(m: NewMember): Promise<{ id?: string; error?: string }> {
  const bad = checkNewMember(m)
  if (bad) return { error: bad }
  const first = m.first_name.trim(), last = m.last_name.trim(), email = m.email.trim().toLowerCase()
  const admin = createAdminClient()
  const { data, error } = await admin.auth.admin.createUser({
    email, password: m.password, email_confirm: true,
    user_metadata: { first_name: first, last_name: last, full_name: `${first} ${last}`, must_change_password: true },
  })
  if (error || !data.user) {
    const msg = error?.message ?? 'Création impossible'
    return { error: /already|registered|exists/i.test(msg) ? 'Un compte existe déjà avec cette adresse e-mail.' : msg }
  }
  await admin.from('profiles').upsert({ id: data.user.id, first_name: first, last_name: last, full_name: `${first} ${last}`, email })
  return { id: data.user.id }
}
