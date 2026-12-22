'use client'

import { useState } from 'react'
import { setFirstPassword } from './actions'
import { AuthLogo } from '@/components/auth-logo'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

export default function FirstPasswordPage() {
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setPending(true)
    const form = new FormData(event.currentTarget)
    try {
      const result = await setFirstPassword(String(form.get('password') ?? ''), String(form.get('confirmation') ?? ''))
      if (result.error) setError(result.error)
    } catch {
      setError('Une erreur est survenue. Réessaie.')
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <Card className="w-full max-w-sm">
        <CardHeader className="text-center">
          <AuthLogo />
          <CardTitle className="text-2xl">Bienvenue !</CardTitle>
          <CardDescription>Pour ta première connexion, choisis ton propre mot de passe à la place de celui reçu à l’inscription.</CardDescription>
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
        </CardContent>
      </Card>
    </div>
  )
}
