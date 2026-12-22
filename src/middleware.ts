import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { needsCode } from '@/lib/mfa'

/**
 * Middleware: refresh Supabase auth tokens and enforce route protection.
 *
 * Rules:
 * - Public routes (/login): redirect to /accueil when session exists.
 * - Protected routes (/ and everything under /(app)): redirect to /login when no session.
 */
export async function middleware(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value),
          )
          supabaseResponse = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options),
          )
        },
      },
    },
  )

  // Refresh session — IMPORTANT: do not write any logic between createServerClient
  // and supabase.auth.getUser() or tokens may not be refreshed correctly.
  const {
    data: { user },
  } = await supabase.auth.getUser()

  const { pathname } = request.nextUrl

  const isPublicAuthRoute =
    pathname === '/login'

  const isProtectedRoute =
    pathname === '/' || pathname.startsWith('/dashboard') || pathname.startsWith('/clients') || pathname.startsWith('/timer') || pathname.startsWith('/profile') || pathname.startsWith('/rapports') || pathname.startsWith('/taches') || pathname.startsWith('/accueil') || pathname.startsWith('/identifiants')

  // Redirect unauthenticated users away from protected routes
  if (!user && isProtectedRoute) {
    const url = request.nextUrl.clone()
    url.pathname = '/login'
    return NextResponse.redirect(url)
  }

  // Double authentification activée mais code pas encore saisi : rien d'autre n'est accessible
  const open = ['/verification', '/auth/', '/mot-de-passe-oublie', '/suivi/', '/api/'].some((p) => pathname.startsWith(p))
  if (user && !open && (await needsCode(supabase))) {
    const url = request.nextUrl.clone()
    url.pathname = '/verification'
    url.search = pathname === '/login' || pathname === '/' ? '' : `?next=${encodeURIComponent(pathname)}`
    const redirect = NextResponse.redirect(url)
    supabaseResponse.cookies.getAll().forEach((c) => redirect.cookies.set(c)) // garde la session rafraîchie
    return redirect
  }

  // Compte créé par un admin : à la première connexion, choisir son propre mot de passe
  if (user && user.user_metadata?.must_change_password && !open && pathname !== '/premier-mot-de-passe') {
    const url = request.nextUrl.clone()
    url.pathname = '/premier-mot-de-passe'
    url.search = ''
    const redirect = NextResponse.redirect(url)
    supabaseResponse.cookies.getAll().forEach((c) => redirect.cookies.set(c))
    return redirect
  }

  // Redirect authenticated users away from auth pages
  if (user && isPublicAuthRoute) {
    const url = request.nextUrl.clone()
    url.pathname = '/accueil'
    return NextResponse.redirect(url)
  }

  return supabaseResponse
}

export const config = {
  matcher: [
    /*
     * Match all request paths except:
     * - _next/static (static files)
     * - _next/image (image optimization)
     * - favicon.ico, sitemap.xml, robots.txt
     * - public folder files
     */
    '/((?!_next/static|_next/image|favicon.ico|sitemap.xml|robots.txt|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
}
