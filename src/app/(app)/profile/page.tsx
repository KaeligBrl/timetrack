import { redirect } from 'next/navigation'
import { createServerClient } from '@/lib/supabase/server'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { updateProfileAction } from './actions'

export default async function ProfilePage() {
  const supabase = await createServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: profile } = await supabase
    .from('profiles')
    .select('first_name, last_name')
    .eq('id', user.id)
    .maybeSingle()

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Mon profil</h1>
        <p className="mt-1 text-sm text-muted-foreground">Gérez les informations associées à votre compte TimeTrack.</p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Informations personnelles</CardTitle>
          <CardDescription>Votre prénom et votre nom seront affichés dans les branches et l’historique du projet.</CardDescription>
        </CardHeader>
        <CardContent>
          <form action={updateProfileAction} className="max-w-md space-y-4">
            <div className="space-y-2">
              <label htmlFor="first_name" className="text-sm font-medium">Prénom</label>
              <Input id="first_name" name="first_name" autoComplete="given-name" defaultValue={profile?.first_name ?? String(user.user_metadata?.first_name ?? '')} required />
            </div>
            <div className="space-y-2">
              <label htmlFor="last_name" className="text-sm font-medium">Nom</label>
              <Input id="last_name" name="last_name" autoComplete="family-name" defaultValue={profile?.last_name ?? String(user.user_metadata?.last_name ?? '')} required />
            </div>
            <div className="space-y-2">
              <label htmlFor="email" className="text-sm font-medium">Adresse e-mail</label>
              <Input id="email" type="email" value={user.email ?? ''} disabled />
              <p className="text-xs text-muted-foreground">L’adresse e-mail est gérée par votre compte de connexion.</p>
            </div>
            <Button type="submit">Enregistrer les modifications</Button>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
