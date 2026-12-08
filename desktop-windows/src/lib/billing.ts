import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'
import type { ReportEntry } from './api'
import type { Client } from './types'
import { HOURS_PER_DAY } from './days'

const round2 = (n: number) => Math.round(n * 100) / 100
const num = (n: number) => round2(n).toLocaleString('fr-FR')
const eur = (n: number) => new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(n)
const clean = (s: string) => s.replace(/[^\x20-\x7E -ÿ€–—’]/g, '')

export function monthLabel(d: Date): string {
  const s = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' }).format(d)
  return s.charAt(0).toUpperCase() + s.slice(1)
}

export function billingCsv(entries: ReportEntry[], clients: Client[]): string {
  const byId = new Map(clients.map(c => [c.id, c]))
  const esc = (v: string) => /[;"\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v
  const lines = [['Client', 'Projet', 'Tâche', 'Date', 'Personne', 'Heures', 'Jours', 'TJM', 'Montant HT', 'Note'].join(';')]
  for (const e of entries) {
    const c = e.client_id ? byId.get(e.client_id) : undefined
    const h = e.duration_seconds / 3600
    const j = h / HOURS_PER_DAY
    lines.push([
      c?.name ?? 'Sans client', e.project_name, e.branch_name,
      new Date(e.started_at).toLocaleDateString('fr-FR'), e.user_name,
      num(h), num(j), c?.tjm != null ? num(c.tjm) : '', c?.tjm != null ? num(j * c.tjm) : '', e.note ?? '',
    ].map(v => esc(String(v))).join(';'))
  }
  return '﻿' + lines.join('\r\n')
}

export function billingPdf(entries: ReportEntry[], clients: Client[], month: Date): jsPDF {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const M = 14
  doc.setFont('helvetica', 'bold'); doc.setFontSize(16)
  doc.text(`Relevé de temps — ${monthLabel(month)}`, M, 20)
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(110)
  doc.text(`SheTime · 1 jour = ${HOURS_PER_DAY} h`, M, 26)
  doc.setTextColor(0)
  let y = 32
  const groups = new Map<string, ReportEntry[]>()
  for (const e of entries) {
    const k = e.client_id ?? ''
    groups.set(k, [...(groups.get(k) ?? []), e])
  }
  type T = jsPDF & { lastAutoTable?: { finalY: number } }
  for (const [cid, list] of groups) {
    const c = clients.find(x => x.id === cid)
    const hours = list.reduce((s, e) => s + e.duration_seconds, 0) / 3600
    const days = hours / HOURS_PER_DAY
    if (y > 250) { doc.addPage(); y = 20 }
    doc.setFont('helvetica', 'bold'); doc.setFontSize(12)
    doc.text(clean(c?.name ?? 'Sans client'), M, y + 6)
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9)
    const total = c?.tjm != null ? ` · ${eur(days * c.tjm)} HT (TJM ${eur(c.tjm)})` : ''
    doc.text(`${num(hours)} h · ${num(days)} j${total}`, M, y + 11)
    autoTable(doc, {
      startY: y + 14,
      margin: { left: M, right: M },
      head: [['Date', 'Projet', 'Tâche', 'Personne', 'Heures', 'Note']],
      body: list.map(e => [new Date(e.started_at).toLocaleDateString('fr-FR'), clean(e.project_name), clean(e.branch_name), clean(e.user_name), num(e.duration_seconds / 3600), clean(e.note ?? '')]),
      styles: { fontSize: 8, cellPadding: 1.6 },
      headStyles: { fillColor: [13, 148, 136] },
      columnStyles: { 4: { halign: 'right', cellWidth: 16 }, 5: { cellWidth: 50 } },
    })
    y = ((doc as T).lastAutoTable?.finalY ?? y) + 8
  }
  if (!entries.length) doc.text('Aucune session sur cette période.', M, y + 6)
  return doc
}

export async function saveFile(defaultName: string, ext: string, data: Uint8Array): Promise<string | null> {
  const { save } = await import('@tauri-apps/plugin-dialog')
  const { writeFile } = await import('@tauri-apps/plugin-fs')
  const path = await save({ defaultPath: defaultName, filters: [{ name: ext.toUpperCase(), extensions: [ext] }] })
  if (!path) return null
  await writeFile(path, data)
  return path
}
