import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { createMember } from '@/lib/create-member'

const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Authorization, Content-Type' }

/** Ajout d'un compte depuis l'app (Paramètres › Équipe) : réservé aux membres connectés. */
export async function POST(req: NextRequest) {
  const auth = req.headers.get('Authorization')
  if (!auth?.startsWith('Bearer ')) return NextResponse.json({ error: 'Non connecté' }, { status: 401, headers: CORS })
  const { data: { user }, error } = await createAdminClient().auth.getUser(auth.slice(7))
  if (error || !user) return NextResponse.json({ error: 'Session invalide' }, { status: 401, headers: CORS })
  const body = await req.json().catch(() => ({}))
  const r = await createMember(body)
  return r.error ? NextResponse.json(r, { status: 400, headers: CORS }) : NextResponse.json(r, { headers: CORS })
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS })
}
