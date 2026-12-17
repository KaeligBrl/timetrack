'use client'
import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { usePathname, useSearchParams } from 'next/navigation'

/** Chaque nouvelle page apparaît en fondu, en remontant légèrement. La page n'est pas recréée : rien n'est perdu ni rechargé. */
export function PageTransition({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const path = usePathname(), q = useSearchParams()
  const page = [path, q.get('client'), q.get('moi'), q.get('tab')].join('|')
  const shown = useRef(page)
  useLayoutEffect(() => {
    if (shown.current === page) return // premier affichage, ou même page
    shown.current = page
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    // Sans transformation une fois finie : les fenêtres « fixed » de la page restent bien placées
    const a = ref.current?.animate([{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.22,.8,.3,1)' })
    return () => a?.cancel()
  }, [page])
  return <div ref={ref}>{children}</div>
}
