'use client'
import { useEffect } from 'react'
import { rememberColor } from '@/lib/login-color'

/** Garde la couleur du compte sur cet appareil, pour l'écran de connexion. */
export function RememberColor({ email, color }: { email: string; color: string | null }) {
  useEffect(() => { rememberColor(email, color) }, [email, color])
  return null
}
