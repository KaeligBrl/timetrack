'use client'

import React, { useState } from 'react'
import type { HistorySession } from '@/lib/queries'

interface HistoryTableProps {
  sessions: HistorySession[]
}

function formatDuration(seconds: number): string {
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  const s = seconds % 60
  if (h > 0) return `${h}h ${m.toString().padStart(2, '0')}min`
  if (m > 0) return `${m}min ${s.toString().padStart(2, '0')}s`
  return `${s}s`
}

function formatDate(isoString: string): string {
  return new Date(isoString).toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function HistoryTable({ sessions }: HistoryTableProps) {
  const [expanded, setExpanded] = useState<Set<number>>(new Set())

  if (sessions.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">Aucune session enregistrée pour ce projet.</p>
    )
  }

  function toggle(index: number) {
    setExpanded((prev) => {
      const next = new Set(prev)
      if (next.has(index)) {
        next.delete(index)
      } else {
        next.add(index)
      }
      return next
    })
  }

  return (
    <div className="overflow-x-auto rounded-md border">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b bg-muted/50">
            <th className="px-4 py-2 text-left font-medium text-muted-foreground">Branche</th>
            <th className="px-4 py-2 text-left font-medium text-muted-foreground">Membre</th>
            <th className="px-4 py-2 text-left font-medium text-muted-foreground">Date</th>
            <th className="px-4 py-2 text-left font-medium text-muted-foreground">Durée</th>
            <th className="px-4 py-2 text-left font-medium text-muted-foreground">Détail</th>
          </tr>
        </thead>
        <tbody>
          {sessions.map((session, idx) => (
            <React.Fragment key={`session-${idx}`}>
              <tr
                className="border-b transition-colors hover:bg-muted/30"
              >
                <td className="px-4 py-2 font-medium">{session.branch.name}</td>
                <td className="px-4 py-2 text-muted-foreground">
                  {session.user.full_name ?? 'Utilisateur inconnu'}
                </td>
                <td className="px-4 py-2 text-muted-foreground">{formatDate(session.started_at)}</td>
                <td className="px-4 py-2">{formatDuration(session.total_seconds)}</td>
                <td className="px-4 py-2">
                  {session.entries.length > 1 ? (
                    <button
                      onClick={() => toggle(idx)}
                      className="text-xs text-primary underline-offset-2 hover:underline"
                    >
                      {expanded.has(idx)
                        ? 'Masquer'
                        : `${session.entries.length} entrées`}
                    </button>
                  ) : (
                    <span className="text-xs text-muted-foreground">1 entrée</span>
                  )}
                </td>
              </tr>
              {expanded.has(idx) &&
                session.entries.map((entry, eIdx) => (
                  <tr
                    key={`entry-${idx}-${eIdx}`}
                    className="border-b bg-muted/10 text-xs text-muted-foreground"
                  >
                    <td className="px-4 py-1.5 pl-8" colSpan={2}>
                      {formatDate(entry.started_at)} → {entry.ended_at ? formatDate(entry.ended_at) : '…'}
                    </td>
                    <td className="px-4 py-1.5" colSpan={3}>
                      {entry.duration_seconds !== null
                        ? formatDuration(entry.duration_seconds)
                        : '—'}
                    </td>
                  </tr>
                ))}
            </React.Fragment>
          ))}
        </tbody>
      </table>
    </div>
  )
}
