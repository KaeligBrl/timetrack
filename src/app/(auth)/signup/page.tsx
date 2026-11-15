'use client'

import Link from 'next/link'
import { useState } from 'react'
import { signUp } from './actions'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

export default function SignupPage() {
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setMessage(null)
    setPending(true)
    const formData = new FormData(event.currentTarget)
    const firstName = String(formData.get('first_name') ?? '').trim()
    const lastName = String(formData.get('last_name') ?? '').trim()
    const email = String(formData.get('email') ?? '').trim()
    const password = String(formData.get('password') ?? '')
    const confirmation = String(formData.get('password_confirmation') ?? '')

    if (password !== confirmation) {
      setError('Les deux mots de passe ne correspondent pas.')
      setPending(false)
      return
    }

    try {
      const result = await signUp({ firstName, lastName, email, password })
      if (result.error) setError(result.error)
      if (result.message) setMessage(result.message)
    } catch {
      setError('Une erreur inattendue est survenue. Réessayez.')
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 py-8">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle className="text-2xl">Créer un compte TimeTrack</CardTitle>
          <CardDescription>Renseignez vos informations pour rejoindre l’application.</CardDescription>
        </CardHeader>
        <CardContent>
          {message ? (
            <div className="space-y-4">
              <p role="status" className="rounded-md bg-primary/10 px-3 py-3 text-sm">{message}</p>
              <Link href="/login" className="text-sm font-medium text-primary hover:underline">Retour à la connexion</Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <label htmlFor="first_name" className="text-sm font-medium">Prénom</label>
                  <Input id="first_name" name="first_name" autoComplete="given-name" required />
                </div>
                <div className="space-y-2">
                  <label htmlFor="last_name" className="text-sm font-medium">Nom</label>
                  <Input id="last_name" name="last_name" autoComplete="family-name" required />
                </div>
              </div>
              <div className="space-y-2">
                <label htmlFor="email" className="text-sm font-medium">Adresse e-mail</label>
                <Input id="email" name="email" type="email" autoComplete="email" required placeholder="vous@exemple.com" />
              </div>
              <div className="space-y-2">
                <label htmlFor="password" className="text-sm font-medium">Mot de passe</label>
                <Input id="password" name="password" type="password" autoComplete="new-password" minLength={8} required />
                <p className="text-xs text-muted-foreground">8 caractères minimum.</p>
              </div>
              <div className="space-y-2">
                <label htmlFor="password_confirmation" className="text-sm font-medium">Confirmer le mot de passe</label>
                <Input id="password_confirmation" name="password_confirmation" type="password" autoComplete="new-password" minLength={8} required />
              </div>
              {error && <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}
              <Button type="submit" className="w-full" disabled={pending}>{pending ? 'Création du compte…' : 'Créer mon compte'}</Button>
            </form>
          )}
          {!message && <p className="mt-4 text-center text-sm text-muted-foreground">Déjà un compte ? <Link href="/login" className="font-medium text-primary hover:underline">Se connecter</Link></p>}
        </CardContent>
      </Card>
    </div>
  )
}
