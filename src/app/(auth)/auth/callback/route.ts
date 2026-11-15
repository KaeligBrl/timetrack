import { NextResponse, type NextRequest } from 'next/server'
import { createServerClient } from '@/lib/supabase/server'

export async function GET(request: NextRequest) {
  const requestUrl = new URL(request.url)
  const code = requestUrl.searchParams.get('code')
  const next = requestUrl.searchParams.get('next')
  const destination = next && next.startsWith('/') && !next.startsWith('//')
    ? next
    : '/dashboard'

  if (code) {
    const supabase = await createServerClient()
    const { error } = await supabase.auth.exchangeCodeForSession(code)
    if (!error) return NextResponse.redirect(new URL(destination, requestUrl.origin))
  }

  return NextResponse.redirect(new URL('/mot-de-passe-oublie?error=invalid_link', requestUrl.origin))
}
