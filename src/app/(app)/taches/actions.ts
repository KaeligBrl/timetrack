'use server'
import { revalidatePath } from 'next/cache'
import { createServerClient } from '@/lib/supabase/server'

/* eslint-disable @typescript-eslint/no-explicit-any */
async function db() {
  const s = await createServerClient()
  return s as unknown as { from: (t: string) => any; rpc: (fn: string, a?: Record<string, unknown>) => any }
}
const FIELDS = ['client_id', 'subject', 'status', 'priority', 'due_date', 'notes'] as const

export async function createTaskAction(fd: FormData): Promise<{ id?: string; error?: string }> {
  const s = await db()
  const client_id = (fd.get('client_id') as string) || null
  const member = (fd.get('member_id') as string) || null
  const { data, error } = await s.from('tasks').insert({ subject: 'Nouvelle tâche', client_id }).select('id').single()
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

export async function createClientForTasksAction(fd: FormData): Promise<{ id?: string; error?: string }> {
  const name = ((fd.get('name') as string) || '').trim()
  if (!name) return { error: 'Nom requis' }
  const s = await db()
  const { data, error } = await s.rpc('create_client_for_tasks', { p_name: name })
  revalidatePath('/taches')
  return error ? { error: error.message } : { id: data as string }
}
