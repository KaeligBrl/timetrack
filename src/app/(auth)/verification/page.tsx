import type { Metadata } from 'next'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { AuthLogo } from '@/components/auth-logo'
import { accentVars } from '@/lib/accent'
import { loginColor } from '@/lib/login-color'
import { createServerClient } from '@/lib/supabase/server'
import { cookies } from 'next/headers'
import { MfaCodeForm } from '@/components/mfa'
import { PASSKEY_COOKIE } from '@/lib/passkey-login'
import { signOut } from '../login/actions'

export const metadata: Metadata = { title: 'Vérification' }

export default async function VerificationPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams
  // Seulement une page du site, jamais une adresse externe
  const to = next && /^\/(?![/\\])/.test(next) ? next : '/accueil'
  const { data: { user } } = await (await createServerClient()).auth.getUser()
  const theme = user?.email ? accentVars(await loginColor(user.email.toLowerCase()).catch(() => null)) : null
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      {theme && <style>{`:root, .dark { ${theme} }`}</style>}
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <AuthLogo />
          <CardTitle className="text-2xl">Vérification</CardTitle>
          <CardDescription>Ouvre ton application d’authentification et saisis le code à 6 chiffres de Sheb’app.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <MfaCodeForm to={to} device={!!(await cookies()).get(PASSKEY_COOKIE)} />
          <p className="rounded-md bg-muted px-3 py-2 text-center text-xs text-muted-foreground">Téléphone perdu ? Demande à un admin de réinitialiser ta double authentification.</p>
          <form action={signOut} className="border-t pt-4 text-center text-sm text-muted-foreground">
            {user?.email && <p className="mb-1 break-all">{user.email}</p>}
            <button type="submit" className="font-medium text-primary hover:underline">Utiliser un autre compte</button>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
