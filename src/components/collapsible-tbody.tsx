'use client'
import { useState, type ReactNode } from 'react'

/** Groupe de lignes de tableau : une ligne de cumul, et le détail des timers en accordéon. */
export function CollapsibleTbody({ summary, count, children }: { summary: ReactNode; count: number; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  return (
    <tbody className="border-b last:border-0">
      <tr className="hover:bg-muted/20">
        {summary}
        <td className="px-4 py-2 text-right">
          <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open}
            className="whitespace-nowrap text-xs text-muted-foreground hover:text-foreground">
            {open ? '▾' : '▸'} {count} timers
          </button>
        </td>
      </tr>
      {open && children}
    </tbody>
  )
}
