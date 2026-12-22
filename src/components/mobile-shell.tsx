'use client'
import { useEffect, useState, type ReactNode } from 'react'
import { usePathname } from 'next/navigation'

/** Téléphone : barre en haut + menu qui s'ouvre par-dessus. Ordinateur : menu à gauche comme avant. */
export function MobileShell({ sidebar, children }: { sidebar: ReactNode; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const path = usePathname()
  useEffect(() => { setOpen(false) }, [path])
  useEffect(() => {
    if (!open) return
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('keydown', esc)
    const prev = document.body.style.overflow; document.body.style.overflow = 'hidden'
    return () => { document.removeEventListener('keydown', esc); document.body.style.overflow = prev }
  }, [open])
  return (
    <div className="min-h-screen md:flex">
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
