'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import type { PdfBranch, PdfEntry, PdfProject } from '@/lib/project-pdf'

type Props = {
  project: PdfProject
  branches: PdfBranch[]
  entries: PdfEntry[]
  taux: number | null
}

/** Télécharge le récapitulatif PDF d'un client terminé (une fiche par projet). */
export function ExportProjectPdfButton({ project, branches, entries, taux }: Props) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function handleClick() {
    setBusy(true)
    setError('')
    try {
      // Chargé à la demande : jsPDF n'alourdit pas la page client.
      const { downloadProjectPdf } = await import('@/lib/project-pdf')
      downloadProjectPdf({ project, branches, entries, taux })
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <Button type="button" onClick={handleClick} disabled={busy}>
        {busy ? 'Export…' : '⤓ Exporter en PDF'}
      </Button>
      {error && <p className="text-xs text-destructive">Export impossible : {error}</p>}
    </div>
  )
}
