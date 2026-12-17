'use client'
import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { usePathname, useSearchParams } from 'next/navigation'
import { enterPage } from '@/lib/page-motion'

/** Anime l'arrivée de chaque nouvelle page. La page n'est pas recréée : rien n'est perdu ni rechargé. */
export function PageTransition({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const path = usePathname(), q = useSearchParams()
  const page = [path, q.get('client'), q.get('moi'), q.get('tab')].join('|')
  const shown = useRef(page)
  useLayoutEffect(() => {
    if (shown.current === page) return // premier affichage, ou même page
    shown.current = page
    return enterPage(ref.current)
  }, [page])
  return <div ref={ref}>{children}</div>
}
