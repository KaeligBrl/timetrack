import { NextRequest, NextResponse } from 'next/server'
import { fallbackColor } from '@/lib/login-color'
import { createAdminClient } from '@/lib/supabase/admin'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** Couleur du bouton « Se connecter », avant la connexion. Même forme de réponse pour un compte connu, sans couleur ou inconnu. */
export async function POST(req: NextRequest) {
  const headers = { 'Cache-Control': 'no-store' }
  const body = (await req.json().catch(() => null)) as { email?: unknown } | null
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : ''
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return NextResponse.json({ color: null }, { headers })
  try {
    const { data } = await createAdminClient().from('profiles').select('color').eq('email', email).limit(1)
    const chosen = (data?.[0]?.color as string | null | undefined)?.match(/^#?([0-9a-f]{6})$/i)
    const other = fallbackColor(email, process.env.SUPABASE_SERVICE_ROLE_KEY!)
    return NextResponse.json({ color: chosen ? `#${chosen[1].toUpperCase()}` : other }, { headers })
  } catch {
    return NextResponse.json({ color: null }, { headers })
  }
}
