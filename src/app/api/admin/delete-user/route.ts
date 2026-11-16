import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'

export async function DELETE(req: NextRequest) {
  const authHeader = req.headers.get('Authorization')
  if (!authHeader?.startsWith('Bearer ')) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  const token = authHeader.slice(7)

  // Verify the caller's token and get their user id
  const admin = createAdminClient()
  const { data: { user: caller }, error: authError } = await admin.auth.getUser(token)
  if (authError || !caller) {
    return NextResponse.json({ error: 'Invalid token' }, { status: 401 })
  }

  const { user_id } = await req.json().catch(() => ({}))
  if (!user_id || typeof user_id !== 'string') {
    return NextResponse.json({ error: 'user_id required' }, { status: 400 })
  }
  if (user_id === caller.id) {
    return NextResponse.json({ error: 'Cannot delete yourself' }, { status: 400 })
  }

  const { error } = await admin.auth.admin.deleteUser(user_id)
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
  return NextResponse.json({ success: true })
}
