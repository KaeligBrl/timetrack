'use client'
import { useEffect } from 'react'
import { rememberColors, type Person } from '@/lib/login-color'

/** Garde les couleurs de l'équipe sur cet appareil, pour l'écran de connexion. */
export function RememberColors({ team }: { team: Person[] }) {
  useEffect(() => { rememberColors(team) }, [team])
  return null
}
