import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'

// Copie web de desktop-windows/src/lib/pdf.ts (types simplifiés, téléchargement navigateur).

export interface PdfProject { name: string; completed_at: string | null; budget_ht: number | null }
export interface PdfBranch {
  id: string
  name: string
  allocated_hours: number
  logged_seconds: number
  budget_ht: number | null
  color: string | null
  assignees: string[]
}
export interface PdfEntry {
  branch_id: string
  user_id: string | null
  user_name: string
  started_at: string
  duration_seconds: number
  note?: string | null
}
type Project = PdfProject
type Branch = PdfBranch
type ProjectEntry = PdfEntry

// Couleurs Sheb’app (RGB)
const ACCENT: [number, number, number] = [13, 148, 136]
const TEXT: [number, number, number] = [15, 23, 42]
const MUTED: [number, number, number] = [100, 116, 139]
const BORDER: [number, number, number] = [226, 232, 240]
const ACCENT_BG: [number, number, number] = [240, 253, 250]
const GREEN: [number, number, number] = [22, 163, 74]
const RED: [number, number, number] = [220, 38, 38]

// Les polices standard du PDF ne connaissent pas les espaces fines d'Intl.
const clean = (s: string) => s.replace(/[  ]/g, ' ')

const hours = (sec: number) => {
  const s = Math.max(0, Math.round(sec))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  return h > 0 ? `${h}h${String(m).padStart(2, '0')}` : `${m} min`
}
const signedHours = (sec: number) => (sec >= 0 ? '+' : '-') + hours(Math.abs(sec))
const eur = (n: number) => clean(new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(n))
const date = (d: Date | string) => clean(new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' }).format(new Date(d)))

export interface ProjectPdfInput {
  project: Project
  branches: Branch[]
  entries: ProjectEntry[]
  /** Taux horaire HT (€/h) pour estimer le coût réel ; null = pas de colonne coût. */
  taux: number | null
  generatedAt?: Date
}

interface TaskStats {
  branch: Branch
  allocated: number
  logged: number
  delta: number
  pct: number
  members: { name: string; sessions: number; seconds: number }[]
  first: string | null
  last: string | null
}

function statsFor(branches: Branch[], entries: ProjectEntry[]): TaskStats[] {
  return branches.map(branch => {
    const own = entries.filter(e => e.branch_id === branch.id)
    const allocated = branch.allocated_hours * 3600
    const logged = own.length ? own.reduce((s, e) => s + e.duration_seconds, 0) : branch.logged_seconds
    const byMember = new Map<string, { name: string; sessions: number; seconds: number }>()
    for (const e of own) {
      const key = e.user_id ?? e.user_name
      const m = byMember.get(key) ?? { name: e.user_name, sessions: 0, seconds: 0 }
      m.sessions += 1
      m.seconds += e.duration_seconds
      byMember.set(key, m)
    }
    return {
      branch,
      allocated,
      logged,
      delta: allocated - logged,
      pct: allocated > 0 ? Math.round((logged / allocated) * 100) : 0,
      members: [...byMember.values()].sort((a, b) => b.seconds - a.seconds),
      first: own[0]?.started_at ?? null,
      last: own[own.length - 1]?.started_at ?? null,
    }
  })
}

/** Construit le récapitulatif PDF d'un client terminé, avec une fiche par projet. */
export function buildProjectPdf({ project, branches, entries, taux, generatedAt = new Date() }: ProjectPdfInput): jsPDF {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const W = doc.internal.pageSize.getWidth()
  const M = 16
  const tasks = statsFor(branches, entries)

  const totalAllocated = tasks.reduce((s, t) => s + t.allocated, 0)
  const totalLogged = tasks.reduce((s, t) => s + t.logged, 0)
  const totalDelta = totalAllocated - totalLogged
  const budget = project.budget_ht ?? (branches.some(b => b.budget_ht != null) ? branches.reduce((s, b) => s + (b.budget_ht ?? 0), 0) : null)
  const cost = taux ? (totalLogged / 3600) * taux : null

  // ── En-tête ────────────────────────────────────────────────────────────────
  doc.setFillColor(...ACCENT)
  doc.rect(0, 0, W, 4, 'F')
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(10)
  doc.setTextColor(...ACCENT)
  doc.text("Sheb'app", M, 16)
  doc.setFont('helvetica', 'normal')
  doc.setTextColor(...MUTED)
  doc.text(`Généré le ${date(generatedAt)}`, W - M, 16, { align: 'right' })

  doc.setFontSize(9)
  doc.text('RÉCAPITULATIF CLIENT', M, 28)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(22)
  doc.setTextColor(...TEXT)
  doc.text(clean(project.name), M, 38)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(10)
  doc.setTextColor(...MUTED)
  const status = project.completed_at ? `Client terminé le ${date(project.completed_at)}` : 'Client terminé'
  doc.text(`${status} · ${tasks.length} projet${tasks.length > 1 ? 's' : ''}`, M, 45)

  // ── Indicateurs ────────────────────────────────────────────────────────────
  const kpis: { label: string; value: string; color?: [number, number, number] }[] = [
    { label: 'Temps alloué', value: hours(totalAllocated) },
    { label: 'Temps réel', value: hours(totalLogged) },
    { label: 'Écart', value: signedHours(totalDelta), color: totalDelta >= 0 ? GREEN : RED },
  ]
  if (budget != null) kpis.push({ label: 'Budget HT', value: eur(budget) })
  if (cost != null) kpis.push({ label: 'Coût réel estimé', value: eur(cost) })
  if (budget != null && cost != null) kpis.push({ label: 'Marge', value: eur(budget - cost), color: budget - cost >= 0 ? GREEN : RED })

  const perRow = 3
  const gap = 4
  const boxW = (W - 2 * M - gap * (perRow - 1)) / perRow
  const boxH = 18
  let y = 53
  kpis.forEach((k, i) => {
    const x = M + (i % perRow) * (boxW + gap)
    const by = y + Math.floor(i / perRow) * (boxH + gap)
    doc.setFillColor(...ACCENT_BG)
    doc.setDrawColor(...BORDER)
    doc.roundedRect(x, by, boxW, boxH, 2, 2, 'FD')
    doc.setFontSize(7.5)
    doc.setTextColor(...MUTED)
    doc.text(k.label.toUpperCase(), x + 4, by + 6.5)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(13)
    doc.setTextColor(...(k.color ?? TEXT))
    doc.text(k.value, x + 4, by + 14)
    doc.setFont('helvetica', 'normal')
  })
  y += Math.ceil(kpis.length / perRow) * (boxH + gap) + 6

  // ── Synthèse par projet ─────────────────────────────────────────────────────
  const sectionTitle = (title: string, at: number) => {
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(11)
    doc.setTextColor(...TEXT)
    doc.text(title, M, at)
    doc.setFont('helvetica', 'normal')
  }
  sectionTitle('Synthèse par projet', y)

  const head = ['Projet', 'Assigné(s)', 'Alloué', 'Réel', 'Écart', 'Conso.']
  if (branches.some(b => b.budget_ht != null)) head.push('Budget HT')
  const hasBudget = head.length === 7

  autoTable(doc, {
    startY: y + 3,
    margin: { left: M, right: M },
    head: [head],
    body: tasks.map(t => {
      const row = [
        clean(t.branch.name),
        clean(t.branch.assignees.join(', ') || '—'),
        hours(t.allocated),
        hours(t.logged),
        signedHours(t.delta),
        `${t.pct} %`,
      ]
      if (hasBudget) row.push(t.branch.budget_ht != null ? eur(t.branch.budget_ht) : '—')
      return row
    }),
    foot: [[
      'Total', '', hours(totalAllocated), hours(totalLogged), signedHours(totalDelta),
      `${totalAllocated > 0 ? Math.round((totalLogged / totalAllocated) * 100) : 0} %`,
      ...(hasBudget ? [eur(branches.reduce((s, b) => s + (b.budget_ht ?? 0), 0))] : []),
    ]],
    theme: 'plain',
    styles: { font: 'helvetica', fontSize: 9, textColor: TEXT, cellPadding: { top: 2.2, bottom: 2.2, left: 2, right: 2 }, lineColor: BORDER },
    headStyles: { fillColor: ACCENT, textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 8.5 },
    footStyles: { fillColor: ACCENT_BG, textColor: TEXT, fontStyle: 'bold' },
    bodyStyles: { lineWidth: { bottom: 0.2 } },
    columnStyles: {
      0: { fontStyle: 'bold' },
      2: { halign: 'right' }, 3: { halign: 'right' }, 4: { halign: 'right' }, 5: { halign: 'right' }, 6: { halign: 'right' },
    },
    didParseCell: data => {
      if (data.column.index >= 2) data.cell.styles.halign = 'right'
      if (data.section === 'body' && data.column.index === 4) {
        data.cell.styles.textColor = tasks[data.row.index].delta >= 0 ? GREEN : RED
      }
    },
  })

  // ── Une fiche par projet ────────────────────────────────────────────────────
  type WithTable = jsPDF & { lastAutoTable?: { finalY: number } }
  y = ((doc as WithTable).lastAutoTable?.finalY ?? y) + 12
  const pageH = doc.internal.pageSize.getHeight()

  tasks.forEach((t, i) => {
    if (y > pageH - 60) { doc.addPage(); y = 20 }
    if (i === 0) { sectionTitle('Détail par projet', y); y += 8 }

    // Liseré de couleur + nom
    const [r, g, b] = hexToRgb(t.branch.color) ?? ACCENT
    doc.setFillColor(r, g, b)
    doc.rect(M, y - 4.2, 1.4, 5.5, 'F')
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(11)
    doc.setTextColor(...TEXT)
    doc.text(clean(t.branch.name), M + 4, y)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8.5)
    doc.setTextColor(...MUTED)
    const period = t.first && t.last ? ` · du ${date(t.first)} au ${date(t.last)}` : ''
    doc.text(`${hours(t.logged)} réalisées sur ${hours(t.allocated)} prévues (${t.pct} %) · écart ${signedHours(t.delta)}${period}`, M + 4, y + 5)
    y += 8

    autoTable(doc, {
      startY: y,
      margin: { left: M + 4, right: M },
      head: [['Membre', 'Sessions', 'Temps', 'Part']],
      body: t.members.length
        ? t.members.map(m => [clean(m.name), String(m.sessions), hours(m.seconds), `${t.logged > 0 ? Math.round((m.seconds / t.logged) * 100) : 0} %`])
        : [['Aucune session enregistrée', '', '', '']],
      theme: 'plain',
      styles: { font: 'helvetica', fontSize: 8.5, textColor: TEXT, cellPadding: 1.8, lineColor: BORDER },
      headStyles: { textColor: MUTED, fontStyle: 'bold', fontSize: 7.5, lineWidth: { bottom: 0.3 } },
      bodyStyles: { lineWidth: { bottom: 0.15 } },
      columnStyles: { 1: { cellWidth: 22 }, 2: { cellWidth: 26 }, 3: { cellWidth: 18 } },
      didParseCell: data => { if (data.column.index >= 1) data.cell.styles.halign = 'right' },
    })
    y = ((doc as WithTable).lastAutoTable?.finalY ?? y) + 4

    const notes = entries.filter(e => e.branch_id === t.branch.id && e.note)
    if (notes.length) {
      if (y > pageH - 30) { doc.addPage(); y = 20 }
      doc.setFont('helvetica', 'bold'); doc.setFontSize(8); doc.setTextColor(...MUTED)
      doc.text('NOTES', M + 4, y + 3)
      doc.setFont('helvetica', 'normal')
      y += 7
      for (const n of notes) {
        const line = doc.splitTextToSize(`${date(n.started_at)} · ${clean(n.user_name)} — ${clean(n.note ?? '')}`, W - 2 * M - 8) as string[]
        if (y + line.length * 4 > pageH - 16) { doc.addPage(); y = 20 }
        doc.setFontSize(8.5); doc.setTextColor(...TEXT)
        doc.text(line, M + 4, y)
        y += line.length * 4 + 1
      }
    }
    y += 6
  })

  // ── Pied de page ───────────────────────────────────────────────────────────
  const pages = doc.getNumberOfPages()
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p)
    doc.setFontSize(8)
    doc.setTextColor(...MUTED)
    doc.text(`${clean(project.name)} — récapitulatif Sheb'app`, M, pageH - 8)
    doc.text(`${p} / ${pages}`, W - M, pageH - 8, { align: 'right' })
  }
  return doc
}

function hexToRgb(hex: string | null): [number, number, number] | null {
  const m = hex?.match(/^#?([0-9a-f]{6})$/i)
  if (!m) return null
  const n = parseInt(m[1], 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

export function pdfFileName(project: Project): string {
  const slug = project.name.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '')
  return `Shebapp-${slug || 'client'}-recapitulatif.pdf`
}

/** Génère le PDF et le télécharge dans le navigateur. */
export function downloadProjectPdf(input: ProjectPdfInput): void {
  buildProjectPdf(input).save(pdfFileName(input.project))
}
