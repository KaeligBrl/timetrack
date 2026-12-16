'use client'

import Link from 'next/link'
import { useState } from 'react'
import { updatePassword } from './actions'
import { AuthLogo } from '@/components/auth-logo'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

export default function ResetPasswordPage() {
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setPending(true)
    const form = new FormData(event.currentTarget)
    try {
      const result = await updatePassword(String(form.get('password') ?? ''), String(form.get('confirmation') ?? ''))
      if (result.error) setError(result.error)
    } catch {
      setError('Le lien est peut-être expiré. Demandez un nouveau lien de réinitialisation.')
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <Card className="w-full max-w-sm">
        <CardHeader className="text-center">
          <AuthLogo />
          <CardTitle className="text-2xl">Nouveau mot de passe</CardTitle>
          <CardDescription>Choisissez un nouveau mot de passe pour votre compte Sheb’app.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <label htmlFor="password" className="text-sm font-medium">Nouveau mot de passe</label>
              <Input id="password" name="password" type="password" autoComplete="new-password" minLength={8} required />
            </div>
            <div className="space-y-2">
              <label htmlFor="confirmation" className="text-sm font-medium">Confirmer le mot de passe</label>
              <Input id="confirmation" name="confirmation" type="password" autoComplete="new-password" minLength={8} required />
            </div>
            {error && <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}
            <Button type="submit" className="w-full" disabled={pending}>{pending ? 'Mise à jour…' : 'Enregistrer le nouveau mot de passe'}</Button>
          </form>
          <p className="mt-4 text-center text-sm"><Link href="/mot-de-passe-oublie" className="text-primary hover:underline">Demander un nouveau lien</Link></p>
        </CardContent>
      </Card>
    </div>
  )
}
