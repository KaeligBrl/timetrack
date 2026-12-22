// Fichier partagé : copie identique dans desktop-windows/src/lib/entry-groups.ts

/** « Logo », « logo  » et « Lógo » donnent la même clé (casse, accents et espaces ignorés). */
export function noteKey(note: string | null | undefined): string {
  return (note ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()
}

/** Jour (Europe/Paris) d'un horodatage, au format AAAA-MM-JJ. */
export function parisDay(iso: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(iso))
}

type Entryish = { branch_id: string; started_at: string; ended_at: string | null; duration_seconds: number | null; note?: string | null }

export type EntryGroup<T extends Entryish> = {
  key: string
  branch_id: string
  day: string
  /** Texte affiché (celui de la session la plus récente du groupe), ou null. */
  note: string | null
  total_seconds: number
  /** Début de la session la plus récente. */
  latest_started_at: string
  /** Sessions du groupe, de la plus ancienne à la plus récente. */
  entries: T[]
}

/** Durée d'une session : la durée enregistrée, sinon fin − début. */
export function entrySeconds(e: Entryish): number {
  if (e.duration_seconds && e.duration_seconds > 0) return e.duration_seconds
  if (!e.ended_at) return 0
  return Math.max(0, Math.floor((new Date(e.ended_at).getTime() - new Date(e.started_at).getTime()) / 1000))
}

/** Regroupe les sessions d'un même projet, un même jour, avec le même « Sur quoi tu travailles ? ». Plus récent d'abord. */
export function groupEntriesByDayNote<T extends Entryish>(entries: T[]): EntryGroup<T>[] {
  const groups = new Map<string, EntryGroup<T>>()
  const sorted = [...entries].sort((a, b) => new Date(a.started_at).getTime() - new Date(b.started_at).getTime())
  for (const e of sorted) {
    const day = parisDay(e.started_at)
    const key = `${e.branch_id}::${day}::${noteKey(e.note)}`
    const g = groups.get(key)
    const note = e.note?.trim() ? e.note.trim() : null
    if (g) {
      g.entries.push(e)
      g.total_seconds += entrySeconds(e)
      g.latest_started_at = e.started_at
      if (note) g.note = note
    } else {
      groups.set(key, { key, branch_id: e.branch_id, day, note, total_seconds: entrySeconds(e), latest_started_at: e.started_at, entries: [e] })
    }
  }
  return [...groups.values()].sort((a, b) => new Date(b.latest_started_at).getTime() - new Date(a.latest_started_at).getTime())
}
