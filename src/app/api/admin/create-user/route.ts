import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getAdminCaller } from '@/lib/api-user'
import { createMember } from '@/lib/create-member'

const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Authorization, Content-Type' }

/** Ajout d'un compte depuis l'app (Paramètres › Équipe) : réservé aux admins. */
export async function POST(req: NextRequest) {
  let admin
  try { admin = createAdminClient() } catch {
    return NextResponse.json({ error: 'Création de compte indisponible : la clé SUPABASE_SERVICE_ROLE_KEY manque dans les variables d’environnement Vercel.' }, { status: 500, headers: CORS })
  }
  const c = await getAdminCaller(admin, req.headers.get('Authorization'))
  if ('error' in c) return NextResponse.json({ error: c.error }, { status: c.status, headers: CORS })
  const body = await req.json().catch(() => ({}))
  const r = await createMember(body)
  return r.error ? NextResponse.json(r, { status: 400, headers: CORS }) : NextResponse.json(r, { headers: CORS })
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS })
}
