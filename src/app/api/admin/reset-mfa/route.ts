import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getAdminCaller } from '@/lib/api-user'

/** Téléphone perdu : un admin retire la double authentification d'un collègue (jamais la sienne). */
export async function POST(req: NextRequest) {
  const admin = createAdminClient()
  const c = await getAdminCaller(admin, req.headers.get('Authorization'))
  if ('error' in c) return NextResponse.json({ error: c.error }, { status: c.status })
  const { user_id } = await req.json().catch(() => ({}))
  if (typeof user_id !== 'string' || !user_id || user_id === c.user.id) return NextResponse.json({ error: 'Personne invalide.' }, { status: 400 })
  const { data, error } = await admin.auth.admin.mfa.listFactors({ userId: user_id })
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  for (const f of data.factors) {
    const r = await admin.auth.admin.mfa.deleteFactor({ userId: user_id, id: f.id })
    if (r.error) return NextResponse.json({ error: r.error.message }, { status: 500 })
  }
  return NextResponse.json({ success: true })
}
