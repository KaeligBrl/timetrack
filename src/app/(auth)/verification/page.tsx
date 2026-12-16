import type { Metadata } from 'next'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { AuthLogo } from '@/components/auth-logo'
import { Button } from '@/components/ui/button'
import { MfaCodeForm } from '@/components/mfa'
import { signOut } from '../login/actions'

export const metadata: Metadata = { title: 'Vérification' }

export default async function VerificationPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams
  // Seulement une page du site, jamais une adresse externe
  const to = next && /^\/(?![/\\])/.test(next) ? next : '/accueil'
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <Card className="w-full max-w-sm">
        <CardHeader className="text-center"><AuthLogo /><CardTitle className="text-2xl">Vérification</CardTitle><CardDescription>Saisis le code à 6 chiffres de ton application d’authentification.</CardDescription></CardHeader>
        <CardContent className="space-y-4">
          <MfaCodeForm to={to} />
          <p className="text-xs text-muted-foreground">Téléphone perdu ? Demande à un admin de réinitialiser ta double authentification.</p>
          <form action={signOut}><Button type="submit" variant="ghost" className="w-full">Se déconnecter</Button></form>
        </CardContent>
      </Card>
    </div>
  )
}
