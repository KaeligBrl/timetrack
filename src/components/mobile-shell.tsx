'use client'
import { useEffect, useState, type ReactNode } from 'react'
import { usePathname } from 'next/navigation'

/** Téléphone : barre en haut + menu qui s'ouvre par-dessus. Ordinateur : menu à gauche comme avant. */
export function MobileShell({ sidebar, children }: { sidebar: ReactNode; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const path = usePathname()
  useEffect(() => { setOpen(false); setLoading(false) }, [path])
  // Un lien vers une autre page : menu fermé tout de suite et barre de chargement (certaines pages mettent 2-3 s)
  useEffect(() => {
    const click = (e: MouseEvent) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
      const a = (e.target as HTMLElement).closest('a[href^="/"]') as HTMLAnchorElement | null
      if (!a || a.target === '_blank' || a.hasAttribute('download')) return
      setOpen(false)
      if (a.pathname !== location.pathname || a.search !== location.search) setLoading(true)
    }
    document.addEventListener('click', click, true)
    return () => document.removeEventListener('click', click, true)
  }, [])
  useEffect(() => { if (!loading) return; const t = setTimeout(() => setLoading(false), 15_000); return () => clearTimeout(t) }, [loading])
  useEffect(() => {
    if (!open) return
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('keydown', esc)
    const prev = document.body.style.overflow; document.body.style.overflow = 'hidden'
    return () => { document.removeEventListener('keydown', esc); document.body.style.overflow = prev }
  }, [open])
  return (
    <div className="min-h-screen md:flex">
      {loading && <div aria-hidden="true" className="page-loading fixed inset-x-0 top-0 z-[60] h-0.5 bg-primary" />}
      <header className="sticky top-0 z-40 flex items-center gap-3 border-b bg-card/95 px-3 py-2 backdrop-blur md:hidden" style={{ paddingTop: 'max(0.5rem, env(safe-area-inset-top))' }}>
        <button type="button" aria-label="Ouvrir le menu" aria-expanded={open} onClick={() => setOpen(true)} className="-ml-1 flex h-10 w-10 items-center justify-center rounded-md text-xl hover:bg-muted">☰</button>
        <span className="text-base font-semibold">Sheb’app</span>
      </header>
      <div className={open ? 'fixed inset-0 z-50 flex md:static md:z-auto' : 'hidden md:flex'}>
        <div className="flex max-h-full w-64 max-w-[85vw] overflow-y-auto shadow-xl md:max-h-none md:w-auto md:max-w-none md:overflow-visible md:shadow-none [&>aside]:min-h-full [&>aside]:w-full md:[&>aside]:w-56" style={{ paddingTop: 'env(safe-area-inset-top)' }}>{sidebar}</div>
        <button type="button" aria-label="Fermer le menu" onClick={() => setOpen(false)} className="flex-1 bg-black/40 md:hidden" />
      </div>
      <main className="min-w-0 flex-1 p-3 sm:p-4 md:p-6">{children}</main>
    </div>
  )
}
