// Réordonner des lignes de tableau à la souris (sans glisser-déposer HTML5, qui ne marche pas
// dans toutes les fenêtres, notamment l'app Mac/Windows). Copie identique dans desktop-windows.
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'

export type RowDrag = { id: string; overId: string | null; after: boolean }

/** Les lignes doivent porter data-row-id. onDrop(dragId, targetId, after) est appelé au lâcher. */
export function useRowReorder(onDrop: (dragId: string, targetId: string, after: boolean) => void) {
  const [drag, setDrag] = useState<RowDrag | null>(null)
  const ref = useRef<RowDrag | null>(null)
  const cb = useRef(onDrop)
  cb.current = onDrop

  useEffect(() => {
    if (!drag) return
    const move = (e: PointerEvent) => {
      const row = (document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null)?.closest('[data-row-id]') as HTMLElement | null
      if (!row || !ref.current) return
      const r = row.getBoundingClientRect()
      const next = { ...ref.current, overId: row.dataset.rowId ?? null, after: e.clientY > r.top + r.height / 2 }
      if (next.overId !== ref.current.overId || next.after !== ref.current.after) { ref.current = next; setDrag(next) }
    }
    const up = (e?: Event) => {
      const d = e?.type === 'pointercancel' ? null : ref.current
      ref.current = null; setDrag(null)
      document.body.style.cursor = ''; document.body.style.userSelect = ''
      if (d?.overId && d.overId !== d.id) cb.current(d.id, d.overId, d.after)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up, { once: true })
    window.addEventListener('pointercancel', up, { once: true })
    return () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up) }
  }, [drag !== null]) // eslint-disable-line react-hooks/exhaustive-deps

  /** À brancher sur onPointerDown de la ligne : ignore les clics sur champs et boutons. */
  function start(e: ReactPointerEvent, id: string) {
    if (e.button !== 0) return
    const el = e.target as HTMLElement
    if (el.closest('input, select, textarea, button, label, a, [data-no-drag]') && !el.closest('[data-drag-handle]')) return
    e.preventDefault()
    // Windows (WebView2) : garder la souris pour nous pendant tout le déplacement.
    try { (e.currentTarget as Element).setPointerCapture(e.pointerId) } catch { /* ignoré */ }
    document.body.style.cursor = 'grabbing'; document.body.style.userSelect = 'none'
    const d = { id, overId: null, after: false }
    ref.current = d; setDrag(d)
  }

  return { drag, start }
}
