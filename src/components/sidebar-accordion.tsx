'use client'
import { useEffect, useState, type ReactNode } from 'react'

/** Section de sidebar repliable ; l'état ouvert/fermé est mémorisé dans ce navigateur. */
export function SidebarAccordion({ storageKey, title, actions, defaultOpen = true, children }: {
  storageKey: string; title: ReactNode; actions?: ReactNode; defaultOpen?: boolean; children: ReactNode
}) {
  const [open, setOpen] = useState(defaultOpen)
  useEffect(() => {
    try { const v = localStorage.getItem(storageKey); if (v !== null) setOpen(v === '1') } catch { /* */ }
  }, [storageKey])
  const toggle = () => setOpen((o) => { try { localStorage.setItem(storageKey, o ? '0' : '1') } catch { /* */ } return !o })
  return (
    <div className="pt-2">
      <div className="flex items-center justify-between px-3 pb-1">
        <span className="flex items-center gap-1">
          <button type="button" onClick={toggle} aria-expanded={open} title={open ? 'Replier' : 'Déplier'}
            className="text-xs text-muted-foreground hover:text-foreground">
            <span className={`inline-block transition-transform ${open ? 'rotate-90' : ''}`}>▸</span>
          </button>
          {title}
        </span>
        {actions}
      </div>
      {open && children}
    </div>
  )
}
