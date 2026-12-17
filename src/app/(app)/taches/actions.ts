'use server'
import { revalidatePath } from 'next/cache'
import { createServerClient } from '@/lib/supabase/server'

/* eslint-disable @typescript-eslint/no-explicit-any */
async function db() {
  const s = await createServerClient()
  return s as unknown as { from: (t: string) => any; rpc: (fn: string, a?: Record<string, unknown>) => any }
}
const FIELDS = ['client', 'subject', 'status', 'priority', 'due_date', 'notes', 'position', 'archived_at'] as const

export async function createTaskAction(fd: FormData): Promise<{ id?: string; error?: string }> {
  const s = await db()
  const client = ((fd.get('client') as string) || '').trim() || null
  const member = (fd.get('member_id') as string) || null
  // Nouvelle tâche en haut de la liste
  const { data: top } = await s.from('tasks').select('position').not('position', 'is', null).order('position').limit(1)
  const position = ((top?.[0]?.position as number | undefined) ?? 1) - 1
  const { data, error } = await s.from('tasks').insert({ subject: 'Nouvelle tâche', client, position }).select('id').single()
  if (error || !data) return { error: error?.message ?? 'Erreur' }
  if (member) await s.from('task_members').insert({ task_id: data.id, user_id: member })
  revalidatePath('/taches')
  return { id: data.id }
}

export async function updateTaskAction(fd: FormData): Promise<{ error?: string }> {
  const id = fd.get('id') as string
  const field = fd.get('field') as (typeof FIELDS)[number]
  if (!id || !FIELDS.includes(field)) return { error: 'Champ invalide' }
  const raw = ((fd.get('value') as string | null) ?? '').trim()
  let value: unknown = raw || null
  if (field === 'priority') value = Number(raw) || 2
  if (field === 'position') value = Number(raw)
  if (field === 'subject' && !raw) return { error: 'Le sujet est obligatoire' }
  const s = await db()
  const { error } = await s.from('tasks').update({ [field]: value }).eq('id', id)
  revalidatePath('/taches')
  return error ? { error: error.message } : {}
}

export async function reorderTasksAction(changes: { id: string; position: number }[]): Promise<{ error?: string }> {
  const s = await db()
  const res = await Promise.all(changes.map((c) => s.from('tasks').update({ position: c.position }).eq('id', c.id)))
  revalidatePath('/taches')
  const err = res.find((r) => r.error)?.error
  return err ? { error: err.message } : {}
}

export async function setTaskMembersAction(fd: FormData): Promise<void> {
  const id = fd.get('id') as string
  const ids = ((fd.get('member_ids') as string) || '').split(',').filter(Boolean)
  const s = await db()
  await s.from('task_members').delete().eq('task_id', id)
  if (ids.length) await s.from('task_members').insert(ids.map((user_id) => ({ task_id: id, user_id })))
  revalidatePath('/taches')
}

export async function deleteTaskAction(fd: FormData): Promise<void> {
  const s = await db()
  await s.from('tasks').delete().eq('id', fd.get('id') as string)
  revalidatePath('/taches')
}


// ── Listes modifiables (états, prios, clients) ──────────────────────────────
const LISTS = {
  task_statuses: { id: 'key', fields: ['label', 'color', 'position'] },
  task_priorities: { id: 'value', fields: ['value', 'label', 'color'] },
  task_clients: { id: 'id', fields: ['name', 'color'] },
  appointment_places: { id: 'id', fields: ['emoji', 'label', 'position'] },
} as const
type ListTable = keyof typeof LISTS

function friendly(msg: string) {
  if (/foreign key|violates/i.test(msg)) return 'Impossible : cette valeur est utilisée par des tâches.'
  if (/duplicate|unique/i.test(msg)) return 'Cette valeur existe déjà.'
  return msg
}

export async function listAction(fd: FormData): Promise<{ error?: string }> {
  const table = fd.get('table') as ListTable
  const op = fd.get('op') as 'add' | 'update' | 'delete'
  const conf = LISTS[table]
  if (!conf) return { error: 'Liste inconnue' }
  const raw = JSON.parse((fd.get('data') as string) || '{}') as Record<string, unknown>
  const data = Object.fromEntries(Object.entries(raw).filter(([k]) => (conf.fields as readonly string[]).includes(k)))
  const s = await db()
  const q = s.from(table)
  const { error } = op === 'add' ? await q.insert(data)
    : op === 'update' ? await q.update(data).eq(conf.id, fd.get('id'))
    : await q.delete().eq(conf.id, fd.get('id'))
  revalidatePath('/taches')
  return error ? { error: friendly(error.message) } : {}
}

// ── Rendez-vous et devis ────────────────────────────────────────────────────
const TODO = {
  appointments: ['date', 'time', 'client', 'place', 'subject', 'notes', 'keep_upcoming', 'repeat_weeks', 'paused'],
  quotes: ['name', 'client', 'status', 'sent_on', 'decided_on', 'notes'],
  accompaniments: ['client', 'subject', 'months', 'end_date', 'notes', 'ended'],
} as const
type TodoTable = keyof typeof TODO

/** Tables avec une équipe : table des personnes, colonne, fonction qui remplace l'équipe et son paramètre. */
const MEMBERS: Partial<Record<TodoTable, { table: string; col: string; rpc: string; arg: string }>> = {
  appointments: { table: 'appointment_members', col: 'appointment_id', rpc: 'set_appointment_members', arg: 'p_appointment' },
  accompaniments: { table: 'accompaniment_members', col: 'accompaniment_id', rpc: 'set_accompaniment_members', arg: 'p_accompaniment' },
}

/** Crée / modifie / supprime une ligne ; « members » = équipe ; « review » = rendez-vous de bilan d'un accompagnement. */
export async function todoAction(fd: FormData): Promise<{ id?: string; error?: string }> {
  const table = fd.get('table') as TodoTable
  const op = fd.get('op') as 'add' | 'update' | 'delete' | 'members' | 'review'
  if (!TODO[table]) return { error: 'Table inconnue' }
  const raw = JSON.parse((fd.get('data') as string) || '{}') as Record<string, unknown>
  const data = Object.fromEntries(Object.entries(raw)
    .filter(([k]) => (TODO[table] as readonly string[]).includes(k))
    .map(([k, v]) => [k, typeof v === 'string' ? (v.trim() || null) : v]))
  const id = fd.get('id') as string | null
  const s = await db()
  let error: { message: string } | null = null
  let newId: string | undefined
  const team = MEMBERS[table]
  if (op === 'add') {
    const r = await s.from(table).insert(data).select('id').single()
    error = r.error; newId = r.data?.id
    const me = raw.member_id as string | undefined
    if (!error && newId && me && team) await s.from(team.table).insert({ [team.col]: newId, user_id: me })
  } else if (op === 'update') {
    error = (await s.from(table).update(data).eq('id', id)).error
  } else if (op === 'delete') {
    error = (await s.from(table).delete().eq('id', id)).error
  } else if (op === 'members' && team) {
    const ids = (raw.member_ids as string[] | undefined) ?? []
    error = (await s.rpc(team.rpc, { [team.arg]: id, p_users: ids })).error
  } else if (op === 'review' && table === 'accompaniments') {
    error = (await s.rpc('schedule_accompaniment_review', { p_accompaniment: id, p_date: raw.date })).error
  }
  revalidatePath('/taches', 'layout')
  return error ? { error: error.message } : { id: newId }
}
