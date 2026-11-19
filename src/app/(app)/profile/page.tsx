import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { createServerClient } from '@/lib/supabase/server'

export const metadata: Metadata = { title: 'Mon profil' }
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { updateProfileAction, changePasswordAction } from './actions'

export default async function ProfilePage({ searchParams }: { searchParams: Promise<{ password?: string }> }) {
  const supabase = await createServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  const { data: profile } = await supabase.from('profiles').select('first_name, last_name').eq('id', user.id).maybeSingle()
  const params = await searchParams

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div><h1 className="text-2xl font-semibold">Mon profil</h1><p className="mt-1 text-sm text-muted-foreground">Gérez les informations associées à votre compte SheTime.</p></div>
      <Card>
        <CardHeader><CardTitle>Informations personnelles</CardTitle><CardDescription>Votre prénom et votre nom seront affichés dans les branches et l’historique du projet.</CardDescription></CardHeader>
        <CardContent>
          <form action={updateProfileAction} className="max-w-md space-y-4">
            <div className="space-y-2"><label htmlFor="first_name" className="text-sm font-medium">Prénom</label><Input id="first_name" name="first_name" autoComplete="given-name" defaultValue={profile?.first_name ?? String(user.user_metadata?.first_name ?? '')} required /></div>
            <div className="space-y-2"><label htmlFor="last_name" className="text-sm font-medium">Nom</label><Input id="last_name" name="last_name" autoComplete="family-name" defaultValue={profile?.last_name ?? String(user.user_metadata?.last_name ?? '')} required /></div>
            <div className="space-y-2"><label htmlFor="email" className="text-sm font-medium">Adresse e-mail</label><Input id="email" type="email" value={user.email ?? ''} disabled /><p className="text-xs text-muted-foreground">L’adresse e-mail est gérée par votre compte de connexion.</p></div>
            <Button type="submit">Enregistrer les modifications</Button>
          </form>
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>Sécurité</CardTitle><CardDescription>Modifiez le mot de passe de votre compte.</CardDescription></CardHeader>
        <CardContent>
          {params.password === 'updated' && <p className="mb-4 text-sm text-green-700">Votre mot de passe a été modifié.</p>}
          {params.password === 'mismatch' && <p className="mb-4 text-sm text-destructive">Les deux mots de passe ne correspondent pas.</p>}
          {params.password === 'too-short' && <p className="mb-4 text-sm text-destructive">Le mot de passe doit contenir au moins 8 caractères.</p>}
          {params.password === 'error' && <p className="mb-4 text-sm text-destructive">Impossible de modifier le mot de passe. Réessayez.</p>}
          <form action={changePasswordAction} className="max-w-md space-y-4">
            <div className="space-y-2"><label htmlFor="new_password" className="text-sm font-medium">Nouveau mot de passe</label><Input id="new_password" name="new_password" type="password" minLength={8} autoComplete="new-password" required /></div>
            <div className="space-y-2"><label htmlFor="confirm_password" className="text-sm font-medium">Confirmer le mot de passe</label><Input id="confirm_password" name="confirm_password" type="password" minLength={8} autoComplete="new-password" required /></div>
            <Button type="submit">Mettre à jour le mot de passe</Button>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
