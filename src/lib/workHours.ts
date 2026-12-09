// Fin du créneau de travail en cours pour un timer démarré à `start` :
// début de pause si on a démarré avant, sinon fin de journée.
export interface WorkHours { day_end: string; pause_start?: string | null; pause_end?: string | null }

function at(hhmm: string | null | undefined, ref: Date): Date | null {
  if (!hhmm) return null
  const [h, m] = hhmm.split(':').map(Number)
  if (!Number.isFinite(h) || !Number.isFinite(m)) return null
  return new Date(ref.getFullYear(), ref.getMonth(), ref.getDate(), h, m, 0, 0)
}

export function slotEnd(start: Date, p: WorkHours): Date | null {
  const ps = at(p.pause_start, start), pe = at(p.pause_end, start), end = at(p.day_end, start)
  if (ps && pe && ps < pe && start < ps) return ps
  if (end && start < end) return end
  return null
}
