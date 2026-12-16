'use client'

import Link from 'next/link'
import { useState } from 'react'
import { requestPasswordReset } from './actions'
import { AuthLogo } from '@/components/auth-logo'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

export default function ForgotPasswordPage() {
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setMessage(null)
    setPending(true)
    const form = new FormData(event.currentTarget)
    try {
      const result = await requestPasswordReset(String(form.get('email') ?? ''))
      if (result.error) setError(result.error)
      if (result.message) setMessage(result.message)
    } catch {
      setError('Une erreur est survenue. Veuillez réessayer.')
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <Card className="w-full max-w-sm">
        <CardHeader className="text-center">
          <AuthLogo />
          <CardTitle className="text-2xl">Mot de passe oublié</CardTitle>
          <CardDescription>Indiquez votre adresse e-mail pour recevoir un lien de réinitialisation.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <label htmlFor="email" className="text-sm font-medium">Adresse e-mail</label>
              <Input id="email" name="email" type="email" autoComplete="email" placeholder="vous@exemple.com" required />
            </div>
            {error && <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}
            {message && <p role="status" className="rounded-md bg-primary/10 px-3 py-2 text-sm">{message}</p>}
            <Button type="submit" className="w-full" disabled={pending}>{pending ? 'Envoi…' : 'Envoyer le lien'}</Button>
          </form>
          <p className="mt-4 text-center text-sm"><Link href="/login" className="text-primary hover:underline">Retour à la connexion</Link></p>
        </CardContent>
      </Card>
    </div>
  )
}
