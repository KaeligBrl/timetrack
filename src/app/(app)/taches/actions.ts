'use server'
import { revalidatePath } from 'next/cache'
import { createServerClient } from '@/lib/supabase/server'

/* eslint-disable @typescript-eslint/no-explicit-any */
async function db() {
  const s = await createServerClient()
  return s as unknown as { from: (t: string) => any; rpc: (fn: string, a?: Record<string, unknown>) => any }
}
const FIELDS = ['client', 'subject', 'status', 'priority', 'due_date', 'notes', 'position'] as const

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
