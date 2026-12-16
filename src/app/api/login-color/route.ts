import { NextRequest, NextResponse } from 'next/server'
import { loginColor } from '@/lib/login-color'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** Couleur du bouton « Se connecter », avant la connexion. Même forme de réponse pour un compte connu, sans couleur ou inconnu. */
export async function POST(req: NextRequest) {
  const headers = { 'Cache-Control': 'no-store' }
  const body = (await req.json().catch(() => null)) as { email?: unknown } | null
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : ''
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return NextResponse.json({ color: null }, { headers })
  try {
    return NextResponse.json({ color: await loginColor(email) }, { headers })
  } catch {
    return NextResponse.json({ color: null }, { headers })
  }
}
