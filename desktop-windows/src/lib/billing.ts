import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'
import type { ReportEntry } from './api'
import { HOURS_PER_DAY } from './days'

const round2 = (n: number) => Math.round(n * 100) / 100
const num = (n: number) => round2(n).toLocaleString('fr-FR')
const eur = (n: number) => new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(n)
const clean = (s: string) => s.replace(/[^\x20-\x7E -ÿ€–—’]/g, '')

export function monthLabel(d: Date): string {
  const s = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' }).format(d)
  return s.charAt(0).toUpperCase() + s.slice(1)
}

export function billingCsv(entries: ReportEntry[]): string {
  const esc = (v: string) => /[;"\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v
  const lines = [['Client / projet', 'Tâche', 'Date', 'Personne', 'Heures', 'Jours', 'TJM', 'Montant HT', 'Note'].join(';')]
  for (const e of entries) {
    const h = e.duration_seconds / 3600
    const j = h / HOURS_PER_DAY
    lines.push([
      e.project_name, e.branch_name, new Date(e.started_at).toLocaleDateString('fr-FR'), e.user_name,
      num(h), num(j), e.project_tjm != null ? num(e.project_tjm) : '', e.project_tjm != null ? num(j * e.project_tjm) : '', e.note ?? '',
    ].map(v => esc(String(v))).join(';'))
  }
  return '\uFEFF' + lines.join('\r\n')
}

export function billingPdf(entries: ReportEntry[], month: Date): jsPDF {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const M = 14
  doc.setFont('helvetica', 'bold'); doc.setFontSize(16)
  doc.text(`Relevé de temps — ${monthLabel(month)}`, M, 20)
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(110)
  doc.text(`SheTime · 1 jour = ${HOURS_PER_DAY} h`, M, 26)
  doc.setTextColor(0)
  let y = 32
  const groups = new Map<string, ReportEntry[]>()
  for (const e of entries) groups.set(e.project_id, [...(groups.get(e.project_id) ?? []), e])
  type T = jsPDF & { lastAutoTable?: { finalY: number } }
  for (const list of groups.values()) {
    const first = list[0]
    const hours = list.reduce((s, e) => s + e.duration_seconds, 0) / 3600
    const days = hours / HOURS_PER_DAY
    if (y > 250) { doc.addPage(); y = 20 }
    doc.setFont('helvetica', 'bold'); doc.setFontSize(12)
    doc.text(clean(first.project_name), M, y + 6)
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9)
    const total = first.project_tjm != null ? ` · ${eur(days * first.project_tjm)} HT (TJM ${eur(first.project_tjm)})` : ''
    doc.text(`${num(hours)} h · ${num(days)} j${total}`, M, y + 11)
    autoTable(doc, {
      startY: y + 14,
      margin: { left: M, right: M },
      head: [['Date', 'Tâche', 'Personne', 'Heures', 'Note']],
      body: list.map(e => [new Date(e.started_at).toLocaleDateString('fr-FR'), clean(e.branch_name), clean(e.user_name), num(e.duration_seconds / 3600), clean(e.note ?? '')]),
      styles: { fontSize: 8, cellPadding: 1.6 },
      headStyles: { fillColor: [13, 148, 136] },
      columnStyles: { 3: { halign: 'right', cellWidth: 16 }, 4: { cellWidth: 60 } },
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
