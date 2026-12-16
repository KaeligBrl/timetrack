'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { signIn } from './actions'
import { accentVars } from '@/lib/accent'
import { passkeyAvailable, passkeyName } from '@/lib/passkey'
import { loginWithPasskey } from '@/lib/passkey-login'
import { AuthLogo } from '@/components/auth-logo'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'

export function LoginForm({ passkey }: { passkey: boolean }) {
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  // Proposé seulement si cet appareil a été activé dans Mon profil
  const [touch, setTouch] = useState<string | null>(null)
  useEffect(() => { if (passkey) passkeyAvailable().then((ok) => { if (ok) setTouch(passkeyName()) }) }, [passkey])

  // Couleur du compte, demandée au site dès que l'e-mail est complet
  const [color, setColor] = useState<string | null>(null)
  const emailRef = useRef<HTMLInputElement>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  function updateColor() {
    clearTimeout(timer.current)
    timer.current = setTimeout(async () => {
      const email = emailRef.current?.value ?? ''
      let found: string | null = null
      try {
        if (email.includes('@')) found = (await (await fetch('/api/login-color', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email }) })).json()).color
      } catch { /* hors ligne : couleur par défaut */ }
      if ((emailRef.current?.value ?? '') === email) setColor(found) // ignore une réponse dépassée
    }, 250)
  }
  useEffect(() => { updateColor(); return () => clearTimeout(timer.current) }, []) // e-mail déjà rempli par le navigateur
  const theme = accentVars(color)

  async function handleTouch() {
    setError(null)
    setPending(true)
    try {
      await loginWithPasskey()
      window.location.assign('/accueil') // rechargement complet : le serveur lit la nouvelle session
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Une erreur inattendue est survenue.')
      setPending(false)
    }
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setPending(true)

    const formData = new FormData(event.currentTarget)
    const email = formData.get('email') as string
    const password = formData.get('password') as string

    try {
      const result = await signIn(email, password)
      // If we get here, signIn returned an error (success redirects away)
      if (result?.error) {
        setError(result.error)
      }
    } catch {
      setError('Une erreur inattendue est survenue.')
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      {theme && <style>{`:root, .dark { ${theme} }`}</style>}
      <Card className="w-full max-w-sm">
        <CardHeader className="text-center">
          <AuthLogo />
          <CardTitle className="text-2xl">Sheb’app</CardTitle>
          <CardDescription>
            Connectez-vous à votre compte
          </CardDescription>
        </CardHeader>
        <CardContent>
          {touch && (
            <div className="mb-4 space-y-4">
              <Button type="button" className="w-full" disabled={pending} onClick={handleTouch}>Se connecter avec {touch}</Button>
              <div className="flex items-center gap-3 text-xs text-muted-foreground"><span className="h-px flex-1 bg-border" />ou avec ton mot de passe<span className="h-px flex-1 bg-border" /></div>
            </div>
          )}
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <label
                htmlFor="email"
                className="text-sm font-medium leading-none"
              >
                Adresse e-mail
              </label>
              <Input
                id="email"
                name="email"
                type="email"
                autoComplete="username"
                ref={emailRef}
                onChange={updateColor}
                required
                placeholder="vous@exemple.com"
              />
            </div>
            <div className="space-y-2">
              <label
                htmlFor="password"
                className="text-sm font-medium leading-none"
              >
                Mot de passe
              </label>
              <Input
                id="password"
                name="password"
                type="password"
                autoComplete="current-password"
                required
              />
            </div>

            <div className="-mt-2 text-right">
              <Link href="/mot-de-passe-oublie" className="text-sm text-primary hover:underline">Mot de passe oublié ?</Link>
            </div>

            {error && (
              <p
                role="alert"
                className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive"
              >
                {error}
              </p>
            )}

            <Button type="submit" variant={touch && !color ? 'outline' : 'default'} className="w-full" disabled={pending}>
              {pending ? 'Connexion…' : 'Se connecter'}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
